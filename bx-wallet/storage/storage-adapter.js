
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { WalletError } = require('../utils/errors');

const DEFAULTS = Object.freeze({
  driver: 'file',
  directory: path.resolve(process.cwd(), 'data'),
  fileExtension: '.json',
  maxFileSize: 10 * 1024 * 1024,
  fileMode: 0o600,
  directoryMode: 0o700,
});

class StorageAdapter {
  constructor(options = {}) {
    this.driver = options.driver || DEFAULTS.driver;

    this.directory = path.resolve(
      options.directory || DEFAULTS.directory
    );

    this.fileExtension =
      options.fileExtension || DEFAULTS.fileExtension;

    this.maxFileSize =
      options.maxFileSize ?? DEFAULTS.maxFileSize;

    this.fileMode =
      options.fileMode ?? DEFAULTS.fileMode;

    this.directoryMode =
      options.directoryMode ?? DEFAULTS.directoryMode;

    this.memory = new Map();
    this.initialized = false;
    this.queue = Promise.resolve();

    this._validateOptions();
  }

  async initialize() {
    if (this.initialized) {
      return this;
    }

    if (this.driver === 'file') {
      await fs.mkdir(this.directory, {
        recursive: true,
        mode: this.directoryMode,
      });
    }

    this.initialized = true;

    return this;
  }

  async get(key, fallback = null) {
    this._ensureInitialized();
    this._validateKey(key);

    return this._runExclusive(async () => {
      if (this.driver === 'memory') {
        if (!this.memory.has(key)) {
          return fallback;
        }

        return this._clone(this.memory.get(key));
      }

      const filePath = this._getFilePath(key);

      try {
        const data = await this._readJsonFile(filePath);
        return data;
      } catch (error) {
        if (error.code === 'ENOENT') {
          return fallback;
        }

        throw error;
      }
    });
  }

  async set(key, value) {
    this._ensureInitialized();
    this._validateKey(key);

    const serialized = this._serialize(value);

    return this._runExclusive(async () => {
      if (this.driver === 'memory') {
        this.memory.set(key, this._clone(value));
        return true;
      }

      await this._writeJsonFile(
        this._getFilePath(key),
        serialized
      );

      return true;
    });
  }

  async remove(key) {
    this._ensureInitialized();
    this._validateKey(key);

    return this._runExclusive(async () => {
      if (this.driver === 'memory') {
        return this.memory.delete(key);
      }

      const filePath = this._getFilePath(key);

      try {
        await fs.unlink(filePath);
        return true;
      } catch (error) {
        if (error.code === 'ENOENT') {
          return false;
        }

        throw error;
      }
    });
  }

  async has(key) {
    this._ensureInitialized();
    this._validateKey(key);

    return this._runExclusive(async () => {
      if (this.driver === 'memory') {
        return this.memory.has(key);
      }

      try {
        await fs.access(this._getFilePath(key));
        return true;
      } catch (error) {
        if (error.code === 'ENOENT') {
          return false;
        }

        throw error;
      }
    });
  }

  async clear() {
    this._ensureInitialized();

    return this._runExclusive(async () => {
      if (this.driver === 'memory') {
        this.memory.clear();
        return true;
      }

      const entries = await fs.readdir(this.directory);

      for (const entry of entries) {
        if (!entry.endsWith(this.fileExtension)) {
          continue;
        }

        const filePath = path.join(this.directory, entry);
        const stat = await fs.lstat(filePath);

        if (stat.isFile() && !stat.isSymbolicLink()) {
          await fs.unlink(filePath);
        }
      }

      return true;
    });
  }

  async keys() {
    this._ensureInitialized();

    return this._runExclusive(async () => {
      if (this.driver === 'memory') {
        return Array.from(this.memory.keys());
      }

      const entries = await fs.readdir(this.directory);
      const result = [];

      for (const entry of entries) {
        if (!entry.endsWith(this.fileExtension)) {
          continue;
        }

        const filePath = path.join(this.directory, entry);

        try {
          const stat = await fs.lstat(filePath);

          if (
            stat.isFile() &&
            !stat.isSymbolicLink()
          ) {
            const encoded = entry.slice(
              0,
              -this.fileExtension.length
            );

            result.push(
              Buffer.from(encoded, 'base64url').toString('utf8')
            );
          }
        } catch {
          // Ignore files that disappear during directory scanning.
        }
      }

      return result;
    });
  }

  async getMany(keys) {
    this._ensureInitialized();

    if (!Array.isArray(keys) || keys.length > 1000) {
      throw new WalletError(
        'INVALID_KEYS',
        'Keys must be an array containing at most 1000 entries.'
      );
    }
    for (const key of keys) this._validateKey(key);

    const result = {};

    for (const key of keys) {
      result[key] = await this.get(key);
    }

    return result;
  }

  async setMany(entries) {
    this._ensureInitialized();

    if (
      !entries ||
      typeof entries !== 'object' ||
      Array.isArray(entries)
    ) {
      throw new WalletError(
        'INVALID_ENTRIES',
        'Entries must be an object.'
      );
    }

    const keys = Object.keys(entries);
    if (keys.length > 1000) {
      throw new WalletError('INVALID_ENTRIES', 'At most 1000 entries may be written at once.');
    }

    for (const key of keys) {
      this._validateKey(key);
      this._serialize(entries[key]);
    }

    for (const key of keys) {
      await this.set(key, entries[key]);
    }

    return true;
  }

  async dispose() {
    await this.queue;

    this.memory.clear();
    this.initialized = false;
  }

  _getFilePath(key) {
    const encoded = Buffer
      .from(key, 'utf8')
      .toString('base64url');

    return path.join(
      this.directory,
      `${encoded}${this.fileExtension}`
    );
  }

  async _readJsonFile(filePath) {
    let handle;

    try {
      handle = await fs.open(filePath, 'r');

      const stat = await handle.stat();

      if (!stat.isFile() || stat.size > this.maxFileSize) {
        throw new WalletError(
          'INVALID_STORAGE_FILE',
          'Storage file is invalid or exceeds the size limit.'
        );
      }

      const content = await handle.readFile('utf8');

      try {
        return JSON.parse(content);
      } catch {
        throw new WalletError(
          'INVALID_STORAGE_JSON',
          'Stored data contains invalid JSON.'
        );
      }
    } finally {
      await handle?.close();
    }
  }

  async _writeJsonFile(filePath, serialized) {
    const tempPath = `${filePath}.${randomUUID()}.tmp`;

    let handle;

    try {
      await fs.lstat(filePath).then(stat => {
        if (!stat.isFile() || stat.isSymbolicLink()) {
          throw new WalletError(
            'INVALID_STORAGE_PATH',
            'Storage destination is not a regular file.'
          );
        }
      }).catch(error => {
        if (error.code !== 'ENOENT') {
          throw error;
        }
      });

      handle = await fs.open(tempPath, 'wx', this.fileMode);

      await handle.writeFile(serialized, 'utf8');
      await handle.sync();
      await handle.close();
      handle = null;

      await fs.rename(tempPath, filePath);

      try {
        await fs.chmod(filePath, this.fileMode);
      } catch {
        // Permissions may not be supported on every platform.
      }
    } catch (error) {
      await handle?.close().catch(() => {});

      await fs.unlink(tempPath).catch(() => {});

      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'STORAGE_WRITE_FAILED',
        'Failed to write storage data.',
        { cause: error }
      );
    }
  }

  _serialize(value) {
    let serialized;

    try {
      serialized = JSON.stringify(value);
    } catch (error) {
      throw new WalletError(
        'INVALID_STORAGE_VALUE',
        'Value cannot be serialized to JSON.',
        { cause: error }
      );
    }

    if (typeof serialized !== 'string') {
      throw new WalletError(
        'INVALID_STORAGE_VALUE',
        'Storage value must be JSON serializable.'
      );
    }

    if (
      Buffer.byteLength(serialized, 'utf8') >
      this.maxFileSize
    ) {
      throw new WalletError(
        'STORAGE_SIZE_LIMIT',
        'Storage value exceeds the maximum allowed size.'
      );
    }

    return serialized;
  }

  _validateKey(key) {
    if (
      typeof key !== 'string' ||
      !key.trim() ||
      key.length > 128
    ) {
      throw new WalletError(
        'INVALID_STORAGE_KEY',
        'Storage key must be a non-empty string of at most 128 characters.'
      );
    }
  }

  _validateOptions() {
    if (!['file', 'memory'].includes(this.driver)) {
      throw new WalletError(
        'INVALID_STORAGE_DRIVER',
        'Storage driver must be "file" or "memory".'
      );
    }

    if (
      typeof this.fileExtension !== 'string' ||
      !/^\.[a-zA-Z0-9]+$/.test(this.fileExtension)
    ) {
      throw new WalletError(
        'INVALID_FILE_EXTENSION',
        'Storage file extension is invalid.'
      );
    }

    if (
      !Number.isInteger(this.maxFileSize) ||
      this.maxFileSize <= 0
    ) {
      throw new WalletError(
        'INVALID_STORAGE_LIMIT',
        'maxFileSize must be a positive integer.'
      );
    }
  }

  _ensureInitialized() {
    if (!this.initialized) {
      throw new WalletError(
        'STORAGE_NOT_INITIALIZED',
        'Call initialize() before using storage.'
      );
    }
  }

  _clone(value) {
    return structuredClone(value);
  }

  _runExclusive(operation) {
    const result = this.queue.then(operation);

    this.queue = result.catch(() => {});

    return result;
  }
}

module.exports = {
  StorageAdapter,
  DEFAULTS,
};
