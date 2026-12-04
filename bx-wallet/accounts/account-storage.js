
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const { WalletError } = require('../utils/errors');

const STORAGE_VERSION = 1;
const DEFAULT_FILE_NAME = 'accounts.json';

class AccountStorage {
  constructor({
    directory,
    fileName = DEFAULT_FILE_NAME,
    maxFileSize = 1024 * 1024
} = {}) {
    if (typeof directory !== 'string' || directory.trim() === '') {
      throw new WalletError(
        'INVALID_STORAGE_DIRECTORY',
        'A valid storage directory is required.'
      );
    }

    if (
      typeof fileName !== 'string' ||
      fileName.trim() === '' ||
      path.basename(fileName) !== fileName
    ) {
      throw new WalletError(
        'INVALID_STORAGE_FILE',
        'Invalid storage file name.'
      );
    }

    if (!Number.isSafeInteger(maxFileSize) || maxFileSize <= 0) {
      throw new WalletError(
        'INVALID_MAX_FILE_SIZE',
        'maxFileSize must be a positive safe integer.'
      );
    }

    this.directory = path.resolve(directory);
    this.filePath = path.join(this.directory, fileName);
    this.maxFileSize = maxFileSize;

    this.initialized = false;
    this.operationQueue = Promise.resolve();
  }

  /**
   * Initialize the storage directory and file.
   */
  async initialize() {
    return this._runExclusive(async () => {
      if (this.initialized) {
        return;
      }

      try {
        await fs.mkdir(this.directory, {
          recursive: true,
          mode: 0o700
        });

        try {
          await fs.access(this.filePath);
        } catch (error) {
          if (error.code !== 'ENOENT') {
            throw error;
          }

          await this._writeDocument([]);
        }

        // Validate the existing document before using it.
        await this._readDocument();

        this.initialized = true;
      } catch (error) {
        if (error instanceof WalletError) {
          throw error;
        }

        throw new WalletError(
          'STORAGE_INITIALIZATION_FAILED',
          'Could not initialize account storage.',
          { cause: error }
        );
      }
    });
  }

  /**
   * Load all stored accounts.
   */
  async load() {
    return this._runExclusive(async () => {
      this._assertInitialized();

      const document = await this._readDocument();

      return structuredClone(document.accounts);
    });
  }

  /**
   * Save all accounts.
   *
   * Replaces the stored account list atomically.
   */
  async save(accounts) {
    return this._runExclusive(async () => {
      this._assertInitialized();

      this._validateAccounts(accounts);

      await this._writeDocument(accounts);

      return true;
    });
  }

  /**
   * Find an account by ID.
   */
  async findById(accountId) {
    if (typeof accountId !== 'string' || !accountId.trim()) {
      throw new WalletError(
        'INVALID_ACCOUNT_ID',
        'A valid account ID is required.'
      );
    }

    const accounts = await this.load();

    const account = accounts.find(item => item.id === accountId);

    return account ? structuredClone(account) : null;
  }

  /**
   * Find an account by address.
   */
  async findByAddress(address) {
    if (typeof address !== 'string' || !address.trim()) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'A valid account address is required.'
      );
    }

    const accounts = await this.load();

    const account = accounts.find(
      item => item.address.toLowerCase() === address.trim().toLowerCase()
    );

    return account ? structuredClone(account) : null;
  }

  /**
   * Delete all account metadata.
   *
   * This does not delete private keys or backups stored elsewhere.
   */
  async clear() {
    return this._runExclusive(async () => {
      this._assertInitialized();

      await this._writeDocument([]);

      return true;
    });
  }

  /**
   * Return storage information.
   */
  async getInfo() {
    this._assertInitialized();

    try {
      const stats = await fs.stat(this.filePath);

      return {
        filePath: this.filePath,
        fileSize: stats.size,
        modifiedAt: stats.mtime.toISOString(),
        storageVersion: STORAGE_VERSION
      };
    } catch (error) {
      throw new WalletError(
        'STORAGE_INFO_FAILED',
        'Could not read storage information.',
        { cause: error }
      );
    }
  }

  /**
   * Read and validate the storage document.
   */
  async _readDocument() {
    let content;

    try {
      const stats = await fs.stat(this.filePath);

      if (stats.size > this.maxFileSize) {
        throw new WalletError(
          'STORAGE_FILE_TOO_LARGE',
          'Account storage file exceeds the allowed size.'
        );
      }

      content = await fs.readFile(this.filePath, 'utf8');
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'STORAGE_READ_FAILED',
        'Could not read account storage.',
        { cause: error }
      );
    }

    let document;

    try {
      document = JSON.parse(content);
    } catch (error) {
      throw new WalletError(
        'STORAGE_CORRUPTED',
        'Account storage contains invalid JSON.',
        { cause: error }
      );
    }

    if (
      !document ||
      typeof document !== 'object' ||
      document.version !== STORAGE_VERSION ||
      !Array.isArray(document.accounts)
    ) {
      throw new WalletError(
        'INVALID_STORAGE_FORMAT',
        'Account storage format is invalid or unsupported.'
      );
    }

    this._validateAccounts(document.accounts);

    return document;
  }

  /**
   * Write a new storage document using a temporary file.
   */
  async _writeDocument(accounts) {
    const document = {
      version: STORAGE_VERSION,
      updatedAt: new Date().toISOString(),
      accounts: structuredClone(accounts)
    };
    const serialized = JSON.stringify(document, null, 2);
    if (Buffer.byteLength(serialized, 'utf8') > this.maxFileSize) {
      throw new WalletError(
        'STORAGE_FILE_TOO_LARGE',
        'Account storage would exceed the configured size limit.'
      );
    }

    const temporaryPath = path.join(
      this.directory,
      `.accounts-${randomUUID()}.tmp`
    );

    let handle;

    try {
      handle = await fs.open(temporaryPath, 'wx', 0o600);

      await handle.writeFile(serialized, 'utf8');

      await handle.sync();
      await handle.close();
      handle = null;

      await fs.rename(temporaryPath, this.filePath);

      // Best-effort directory sync for rename durability.
      try {
        const directoryHandle = await fs.open(this.directory, 'r');

        try {
          await directoryHandle.sync();
        } finally {
          await directoryHandle.close();
        }
      } catch {
        // Directory fsync is not supported on every platform.
      }
    } catch (error) {
      if (handle) {
        await handle.close().catch(() => {});
      }

      await fs.unlink(temporaryPath).catch(() => {});

      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'STORAGE_WRITE_FAILED',
        'Could not save account storage.',
        { cause: error }
      );
    }
  }

  /**
   * Validate account records before saving or loading.
   */
  _validateAccounts(accounts) {
    if (!Array.isArray(accounts)) {
      throw new WalletError(
        'INVALID_ACCOUNTS',
        'Accounts must be an array.'
      );
    }

    const ids = new Set();
    const addresses = new Set();
    let defaultCount = 0;

    for (const account of accounts) {
      if (
        !account ||
        typeof account !== 'object' ||
        Array.isArray(account) ||
        typeof account.id !== 'string' ||
        typeof account.name !== 'string' ||
        typeof account.address !== 'string' ||
        typeof account.isDefault !== 'boolean'
      ) {
        throw new WalletError(
          'INVALID_ACCOUNT_RECORD',
          'An account record has an invalid structure.'
        );
      }

      if (
        !account.id.trim() ||
        !account.name.trim() ||
        !account.address.trim() ||
        account.id.length > 128 ||
        account.name.length > 128 ||
        account.address.length > 256
      ) {
        throw new WalletError(
          'INVALID_ACCOUNT_RECORD',
          'Account ID, name, and address cannot be empty.'
        );
      }

      if (ids.has(account.id)) {
        throw new WalletError(
          'DUPLICATE_ACCOUNT_ID',
          'Duplicate account IDs are not allowed.'
        );
      }

      const normalizedAddress = account.address.toLowerCase();

      if (addresses.has(normalizedAddress)) {
        throw new WalletError(
          'DUPLICATE_ACCOUNT_ADDRESS',
          'Duplicate account addresses are not allowed.'
        );
      }

      ids.add(account.id);
      addresses.add(normalizedAddress);

      if (account.isDefault) {
        defaultCount += 1;
      }
    }

    if (defaultCount > 1) {
      throw new WalletError(
        'MULTIPLE_DEFAULT_ACCOUNTS',
        'Only one default account is allowed.'
      );
    }
  }

  _assertInitialized() {
    if (!this.initialized) {
      throw new WalletError(
        'STORAGE_NOT_INITIALIZED',
        'Call initialize() before using account storage.'
      );
    }
  }

  /**
   * Serialize storage operations within this instance.
   */
  _runExclusive(operation) {
    const result = this.operationQueue.then(operation);

    this.operationQueue = result.catch(() => {});

    return result;
  }
}

module.exports = {
  AccountStorage,
  STORAGE_VERSION
};
