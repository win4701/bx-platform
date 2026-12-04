
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const { WalletError } = require('../utils/errors');
const {
  Encryption,
} = require('../security/encryption');

const BACKUP_VERSION = 1;

const DEFAULTS = Object.freeze({
  maxBackupSize: 20 * 1024 * 1024,
  fileMode: 0o600,
  directoryMode: 0o700,
  application: 'BX Wallet',
});

class WalletBackup {
  constructor(options = {}) {
    const {
      encryption,
      storage,
      config = {},
    } = options;

    if (
      !encryption ||
      typeof encryption.encryptObject !== 'function' ||
      typeof encryption.decryptObject !== 'function'
    ) {
      throw new WalletError(
        'INVALID_ENCRYPTION',
        'A valid Encryption instance is required.'
      );
    }

    if (
      !storage ||
      typeof storage.get !== 'function' ||
      typeof storage.set !== 'function'
    ) {
      throw new WalletError(
        'INVALID_STORAGE',
        'Storage must provide get() and set() methods.'
      );
    }

    this.encryption = encryption;
    this.storage = storage;

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    this._validateConfig();
  }

  async createBackup(options = {}) {
    const {
      password,
      metadata = {},
      include = [],
    } = options;

    this._requirePassword(password);

    if (!Array.isArray(include)) {
      throw new WalletError(
        'INVALID_BACKUP_OPTIONS',
        'include must be an array.'
      );
    }

    const allowedKeys = [
      'accounts',
      'keystore',
      'settings',
      'assets',
      'transactionHistory',
    ];

    for (const key of include) {
      if (!allowedKeys.includes(key)) {
        throw new WalletError(
          'INVALID_BACKUP_SECTION',
          `Unsupported backup section: ${key}`
        );
      }
    }

    const sections = include.length
      ? include
      : ['accounts', 'keystore', 'settings', 'assets'];

    const data = {};

    for (const section of sections) {
      const value = await this.storage.get(section, null);

      if (value !== null) {
        data[section] = value;
      }
    }

    if (Object.keys(data).length === 0) {
      throw new WalletError(
        'EMPTY_BACKUP',
        'There is no wallet data to back up.'
      );
    }

    const payload = {
      version: BACKUP_VERSION,
      application: this.config.application,
      createdAt: new Date().toISOString(),
      metadata: this._sanitizeMetadata(metadata),
      data,
    };

    const encrypted = await this.encryption.encryptObject(
      payload,
      password
    );

    const backup = {
      format: 'bx-wallet-backup',
      version: BACKUP_VERSION,
      encrypted,
    };

    this._validateBackupSize(backup);

    return backup;
  }

  async restoreBackup(backup, password, options = {}) {
    this._requirePassword(password);

    const {
      replace = false,
      allowedSections = [
        'accounts',
        'keystore',
        'settings',
        'assets',
        'transactionHistory',
      ],
    } = options;

    this._validateBackup(backup);

    if (!Array.isArray(allowedSections)) {
      throw new WalletError(
        'INVALID_RESTORE_OPTIONS',
        'allowedSections must be an array.'
      );
    }

    const payload = await this.encryption.decryptObject(
      backup.encrypted,
      password
    );

    this._validatePayload(payload);

    const entries = Object.entries(payload.data);

    for (const [key] of entries) {
      if (!allowedSections.includes(key)) {
        throw new WalletError(
          'UNSUPPORTED_BACKUP_SECTION',
          `Backup contains an unsupported section: ${key}`
        );
      }
    }

    const updates = {};

    for (const [key, value] of entries) {
      if (!replace) {
        const current = await this.storage.get(key, null);

        if (current !== null) {
          throw new WalletError(
            'RESTORE_CONFLICT',
            `Storage already contains data for: ${key}`
          );
        }
      }

      updates[key] = value;
    }

    await this._applyUpdates(updates);

    return {
      restored: true,
      sections: Object.keys(updates),
      createdAt: payload.createdAt,
      metadata: payload.metadata,
    };
  }

  async exportToFile(backup, filePath) {
    this._validateBackup(backup);

    if (
      typeof filePath !== 'string' ||
      !filePath.trim()
    ) {
      throw new WalletError(
        'INVALID_FILE_PATH',
        'A valid backup file path is required.'
      );
    }

    const absolutePath = path.resolve(filePath);
    const directory = path.dirname(absolutePath);
    const serialized = JSON.stringify(backup, null, 2);

    this._validateSerializedSize(serialized);

    await fs.mkdir(directory, {
      recursive: true,
      mode: this.config.directoryMode,
    });

    const tempPath = `${absolutePath}.${randomUUID()}.tmp`;

    let handle;

    try {
      handle = await fs.open(
        tempPath,
        'wx',
        this.config.fileMode
      );

      await handle.writeFile(serialized, 'utf8');
      await handle.sync();
      await handle.close();
      handle = null;

      await fs.rename(tempPath, absolutePath);

      try {
        await fs.chmod(
          absolutePath,
          this.config.fileMode
        );
      } catch {
        // File permissions may not be supported on all platforms.
      }

      return {
        exported: true,
        path: absolutePath,
        size: Buffer.byteLength(serialized, 'utf8'),
      };
    } catch (error) {
      await handle?.close().catch(() => {});
      await fs.unlink(tempPath).catch(() => {});

      throw new WalletError(
        'BACKUP_EXPORT_FAILED',
        'Failed to export wallet backup.',
        { cause: error }
      );
    }
  }

  async importFromFile(filePath) {
    if (
      typeof filePath !== 'string' ||
      !filePath.trim()
    ) {
      throw new WalletError(
        'INVALID_FILE_PATH',
        'A valid backup file path is required.'
      );
    }

    let handle;

    try {
      handle = await fs.open(path.resolve(filePath), 'r');

      const stat = await handle.stat();

      if (
        !stat.isFile() ||
        stat.size <= 0 ||
        stat.size > this.config.maxBackupSize
      ) {
        throw new WalletError(
          'INVALID_BACKUP_SIZE',
          'Backup file is empty or exceeds the allowed size.'
        );
      }

      const content = await handle.readFile('utf8');

      let backup;

      try {
        backup = JSON.parse(content);
      } catch {
        throw new WalletError(
          'INVALID_BACKUP_JSON',
          'Backup file contains invalid JSON.'
        );
      }

      this._validateBackup(backup);

      return backup;
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'BACKUP_IMPORT_FAILED',
        'Failed to import wallet backup.',
        { cause: error }
      );
    } finally {
      await handle?.close();
    }
  }

  async _applyUpdates(updates) {
    const previous = {};

    for (const key of Object.keys(updates)) {
      previous[key] = await this.storage.get(key, null);
    }

    const applied = [];

    try {
      for (const [key, value] of Object.entries(updates)) {
        await this.storage.set(key, value);
        applied.push(key);
      }
    } catch (error) {
      for (const key of applied.reverse()) {
        try {
          if (previous[key] === null) {
            await this.storage.remove(key);
          } else {
            await this.storage.set(key, previous[key]);
          }
        } catch {
          // Preserve the original restore error.
        }
      }

      throw new WalletError(
        'BACKUP_RESTORE_FAILED',
        'Failed to restore wallet data. Rollback was attempted.',
        { cause: error }
      );
    }
  }

  _validateBackup(backup) {
    if (
      !backup ||
      typeof backup !== 'object' ||
      Array.isArray(backup)
    ) {
      throw new WalletError(
        'INVALID_BACKUP',
        'Backup must be an object.'
      );
    }

    if (backup.format !== 'bx-wallet-backup') {
      throw new WalletError(
        'INVALID_BACKUP_FORMAT',
        'Unsupported backup format.'
      );
    }

    if (backup.version !== BACKUP_VERSION) {
      throw new WalletError(
        'UNSUPPORTED_BACKUP_VERSION',
        'Unsupported backup version.'
      );
    }

    if (
      !backup.encrypted ||
      typeof backup.encrypted !== 'object' ||
      Array.isArray(backup.encrypted)
    ) {
      throw new WalletError(
        'INVALID_BACKUP_ENVELOPE',
        'Encrypted backup envelope is missing.'
      );
    }

    this._validateBackupSize(backup);
  }

  _validatePayload(payload) {
    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload)
    ) {
      throw new WalletError(
        'INVALID_BACKUP_PAYLOAD',
        'Decrypted backup payload is invalid.'
      );
    }

    if (payload.version !== BACKUP_VERSION) {
      throw new WalletError(
        'UNSUPPORTED_PAYLOAD_VERSION',
        'Unsupported backup payload version.'
      );
    }

    if (
      payload.application !== this.config.application
    ) {
      throw new WalletError(
        'INVALID_BACKUP_APPLICATION',
        'Backup was created by an unsupported application.'
      );
    }

    if (
      typeof payload.createdAt !== 'string' ||
      !Number.isFinite(Date.parse(payload.createdAt))
    ) {
      throw new WalletError(
        'INVALID_BACKUP_DATE',
        'Backup creation date is invalid.'
      );
    }

    if (
      !payload.data ||
      typeof payload.data !== 'object' ||
      Array.isArray(payload.data)
    ) {
      throw new WalletError(
        'INVALID_BACKUP_DATA',
        'Backup data section is invalid.'
      );
    }

    if (
      !payload.metadata ||
      typeof payload.metadata !== 'object' ||
      Array.isArray(payload.metadata)
    ) {
      throw new WalletError(
        'INVALID_BACKUP_METADATA',
        'Backup metadata is invalid.'
      );
    }
  }

  _sanitizeMetadata(metadata) {
    if (
      !metadata ||
      typeof metadata !== 'object' ||
      Array.isArray(metadata)
    ) {
      throw new WalletError(
        'INVALID_METADATA',
        'Backup metadata must be an object.'
      );
    }

    const serialized = JSON.stringify(metadata);

    if (
      typeof serialized !== 'string' ||
      Buffer.byteLength(serialized, 'utf8') > 4096
    ) {
      throw new WalletError(
        'INVALID_METADATA',
        'Backup metadata is invalid or too large.'
      );
    }

    return JSON.parse(serialized);
  }

  _requirePassword(password) {
    if (
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 1024
    ) {
      throw new WalletError(
        'INVALID_BACKUP_PASSWORD',
        'Backup password must contain between 12 and 1024 characters.'
      );
    }
  }

  _validateBackupSize(backup) {
    let serialized;

    try {
      serialized = JSON.stringify(backup);
    } catch {
      throw new WalletError(
        'INVALID_BACKUP',
        'Backup cannot be serialized.'
      );
    }

    this._validateSerializedSize(serialized);
  }

  _validateSerializedSize(serialized) {
    if (
      Buffer.byteLength(serialized, 'utf8') >
      this.config.maxBackupSize
    ) {
      throw new WalletError(
        'BACKUP_SIZE_LIMIT',
        'Backup exceeds the maximum allowed size.'
      );
    }
  }

  _validateConfig() {
    if (
      !Number.isInteger(this.config.maxBackupSize) ||
      this.config.maxBackupSize <= 0
    ) {
      throw new WalletError(
        'INVALID_CONFIG',
        'maxBackupSize must be a positive integer.'
      );
    }

    if (
      typeof this.config.application !== 'string' ||
      !this.config.application.trim()
    ) {
      throw new WalletError(
        'INVALID_CONFIG',
        'Application name must be a non-empty string.'
      );
    }
  }
}

module.exports = {
  WalletBackup,
  BACKUP_VERSION,
  DEFAULTS,
};
