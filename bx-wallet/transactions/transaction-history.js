
'use strict';

const { WalletError } = require('../utils/errors');

const TRANSACTION_STATUSES = Object.freeze([
  'pending',
  'confirmed',
  'failed',
  'dropped',
]);

const DEFAULTS = Object.freeze({
  maxRecords: 10000,
  maxMemoLength: 500,
});

class TransactionHistory {
  constructor({
    storage,
    config = {},
  } = {}) {
    if (
      !storage ||
      typeof storage.load !== 'function' ||
      typeof storage.save !== 'function'
    ) {
      throw new WalletError(
        'INVALID_HISTORY_STORAGE',
        'History storage must implement load() and save().'
      );
    }

    this.storage = storage;

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    if (
      !Number.isSafeInteger(this.config.maxMemoLength) ||
      this.config.maxMemoLength < 0
    ) {
      throw new WalletError(
        'INVALID_HISTORY_CONFIG',
        'maxMemoLength must be a non-negative safe integer.'
      );
    }

    if (
      !Number.isSafeInteger(this.config.maxRecords) ||
      this.config.maxRecords < 1
    ) {
      throw new WalletError(
        'INVALID_HISTORY_CONFIG',
        'maxRecords must be a positive safe integer.'
      );
    }

    this._records = null;
    this._initialized = false;
    this._queue = Promise.resolve();
  }

  /**
   * Load transaction history from storage.
   */
  async initialize() {
    return this._runExclusive(async () => {
      if (this._initialized) {
        return this.listTransactions();
      }

      const records = await this.storage.load();

      if (!Array.isArray(records)) {
        throw new WalletError(
          'INVALID_HISTORY_DATA',
          'Stored transaction history must be an array.'
        );
      }

      if (records.length > this.config.maxRecords) {
        throw new WalletError(
          'HISTORY_LIMIT_EXCEEDED',
          'Stored transaction history exceeds the configured limit.'
        );
      }

      this._records = records.map((record) =>
        this._validateRecord(record)
      );

      this._assertUniqueIds(this._records);
      this._assertUniqueHashes(this._records);
      this._initialized = true;

      return this.listTransactions();
    });
  }

  /**
   * Add a transaction to the history.
   */
  async addTransaction(transaction) {
    return this._runExclusive(async () => {
      this._assertInitialized();

      const record = this._validateRecord(transaction);

      if (this._records.some((item) => item.id === record.id)) {
        throw new WalletError(
          'DUPLICATE_TRANSACTION',
          'A transaction with this ID already exists.'
        );
      }

      if (record.hash && this._records.some((item) => item.hash === record.hash)) {
        throw new WalletError(
          'DUPLICATE_TRANSACTION_HASH',
          'A transaction with this blockchain hash already exists.'
        );
      }

      if (this._records.length >= this.config.maxRecords) {
        throw new WalletError(
          'HISTORY_LIMIT_EXCEEDED',
          'Transaction history has reached its maximum size.'
        );
      }

      const nextRecords = [
        record,
        ...this._records,
      ];

      await this._persist(nextRecords);

      return this._clone(record);
    });
  }

  /**
   * Get a transaction by its local history ID.
   */
  async getTransaction(id) {
    this._assertInitialized();
    this._validateId(id);

    const record = this._records.find((item) => item.id === id);

    return record ? this._clone(record) : null;
  }

  /**
   * Find a transaction by its blockchain hash.
   */
  async findByHash(hash) {
    this._assertInitialized();

    if (typeof hash !== 'string' || !hash.trim()) {
      throw new WalletError(
        'INVALID_TRANSACTION_HASH',
        'A valid transaction hash is required.'
      );
    }

    const normalized = hash.toLowerCase();

    const record = this._records.find(
      (item) =>
        item.hash &&
        item.hash.toLowerCase() === normalized
    );

    return record ? this._clone(record) : null;
  }

  /**
   * Return transaction history with optional filters.
   */
  async listTransactions({
    accountId,
    status,
    type,
    limit = 50,
    offset = 0,
  } = {}) {
    this._assertInitialized();

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > this.config.maxRecords
    ) {
      throw new WalletError(
        'INVALID_LIMIT',
        'limit is outside the allowed range.'
      );
    }

    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new WalletError(
        'INVALID_OFFSET',
        'offset must be a non-negative safe integer.'
      );
    }

    if (
      status !== undefined &&
      !TRANSACTION_STATUSES.includes(status)
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_STATUS',
        'Unsupported transaction status.'
      );
    }

    let results = [...this._records];

    if (accountId !== undefined) {
      if (typeof accountId !== 'string' || !accountId.trim()) {
        throw new WalletError(
          'INVALID_ACCOUNT_ID',
          'A valid account ID is required.'
        );
      }

      results = results.filter(
        (item) => item.accountId === accountId
      );
    }

    if (status !== undefined) {
      results = results.filter(
        (item) => item.status === status
      );
    }

    if (type !== undefined) {
      if (typeof type !== 'string' || !type.trim()) {
        throw new WalletError(
          'INVALID_TRANSACTION_TYPE',
          'A valid transaction type is required.'
        );
      }

      results = results.filter(
        (item) => item.type === type
      );
    }

    return results
      .slice(offset, offset + limit)
      .map((record) => this._clone(record));
  }

  /**
   * Update transaction status and optional blockchain metadata.
   */
  async updateTransaction(id, updates = {}) {
    return this._runExclusive(async () => {
      this._assertInitialized();
      this._validateId(id);

      if (
        !updates ||
        typeof updates !== 'object' ||
        Array.isArray(updates)
      ) {
        throw new WalletError(
          'INVALID_UPDATES',
          'Transaction updates must be an object.'
        );
      }

      const allowedFields = new Set([
        'status',
        'hash',
        'blockHeight',
        'confirmations',
        'error',
        'updatedAt',
      ]);

      for (const field of Object.keys(updates)) {
        if (!allowedFields.has(field)) {
          throw new WalletError(
            'UNKNOWN_UPDATE_FIELD',
            `Unsupported transaction update field: ${field}`
          );
        }
      }

      const index = this._records.findIndex(
        (item) => item.id === id
      );

      if (index === -1) {
        throw new WalletError(
          'TRANSACTION_NOT_FOUND',
          'Transaction was not found.'
        );
      }

      const current = this._records[index];
      const updated = {
        ...current,
        ...updates,
        updatedAt: new Date().toISOString(),
      };

      const validated = this._validateRecord(updated);

      if (validated.hash && this._records.some((item, itemIndex) =>
        itemIndex !== index && item.hash === validated.hash
      )) {
        throw new WalletError(
          'DUPLICATE_TRANSACTION_HASH',
          'A transaction with this blockchain hash already exists.'
        );
      }

      const nextRecords = [...this._records];
      nextRecords[index] = validated;

      await this._persist(nextRecords);

      return this._clone(validated);
    });
  }

  /**
   * Remove a local history record.
   *
   * This does NOT cancel or reverse a blockchain transaction.
   */
  async removeTransaction(id) {
    return this._runExclusive(async () => {
      this._assertInitialized();
      this._validateId(id);

      const index = this._records.findIndex(
        (item) => item.id === id
      );

      if (index === -1) {
        return false;
      }

      const nextRecords = this._records.filter(
        (item) => item.id !== id
      );

      await this._persist(nextRecords);

      return true;
    });
  }

  /**
   * Clear all locally stored history.
   *
   * This does NOT delete transactions from the blockchain.
   */
  async clearHistory() {
    return this._runExclusive(async () => {
      this._assertInitialized();

      await this._persist([]);

      return true;
    });
  }

  /**
   * Get history statistics.
   */
  async getStatistics({ accountId } = {}) {
    this._assertInitialized();

    let records = [...this._records];

    if (accountId !== undefined) {
      if (typeof accountId !== 'string' || !accountId.trim()) {
        throw new WalletError(
          'INVALID_ACCOUNT_ID',
          'A valid account ID is required.'
        );
      }

      records = records.filter(
        (item) => item.accountId === accountId
      );
    }

    const statistics = {
      total: records.length,
      pending: 0,
      confirmed: 0,
      failed: 0,
      dropped: 0,
    };

    for (const record of records) {
      statistics[record.status] += 1;
    }

    return Object.freeze(statistics);
  }

  /**
   * Validate and normalize a history record.
   */
  _validateRecord(record) {
    if (
      !record ||
      typeof record !== 'object' ||
      Array.isArray(record)
    ) {
      throw new WalletError(
        'INVALID_HISTORY_RECORD',
        'Transaction history record must be an object.'
      );
    }

    const requiredStrings = [
      'id',
      'accountId',
      'type',
      'status',
      'createdAt',
    ];

    for (const field of requiredStrings) {
      if (
        typeof record[field] !== 'string' ||
        !record[field].trim()
      ) {
        throw new WalletError(
          'INVALID_HISTORY_RECORD',
          `${field} is required.`
        );
      }
    }

    if (!TRANSACTION_STATUSES.includes(record.status)) {
      throw new WalletError(
        'INVALID_TRANSACTION_STATUS',
        'Unsupported transaction status.'
      );
    }

    if (record.id.length > 128 || record.accountId.length > 128) {
      throw new WalletError(
        'INVALID_HISTORY_RECORD',
        'Record ID or account ID is too long.'
      );
    }

    const createdAt = Date.parse(record.createdAt);

    if (!Number.isFinite(createdAt)) {
      throw new WalletError(
        'INVALID_HISTORY_DATE',
        'createdAt must be a valid date.'
      );
    }

    const normalized = {
      ...record,
      id: record.id.trim(),
      accountId: record.accountId.trim(),
      type: record.type.trim(),
      status: record.status,
      createdAt: new Date(createdAt).toISOString(),
    };

    if (record.hash !== undefined && record.hash !== null) {
      if (
        typeof record.hash !== 'string' ||
        !/^(?:[0-9a-fA-F]{2})+$/.test(record.hash) ||
        record.hash.length % 2 !== 0
      ) {
        throw new WalletError(
          'INVALID_TRANSACTION_HASH',
          'Transaction hash must be valid hexadecimal.'
        );
      }

      normalized.hash = record.hash.toLowerCase();
    }

    if (record.blockHeight !== undefined &&
        record.blockHeight !== null) {
      if (
        !Number.isSafeInteger(record.blockHeight) ||
        record.blockHeight < 0
      ) {
        throw new WalletError(
          'INVALID_BLOCK_HEIGHT',
          'blockHeight must be a non-negative safe integer.'
        );
      }
    }

    if (record.confirmations !== undefined) {
      if (
        !Number.isSafeInteger(record.confirmations) ||
        record.confirmations < 0
      ) {
        throw new WalletError(
          'INVALID_CONFIRMATIONS',
          'confirmations must be a non-negative safe integer.'
        );
      }
    }

    if (record.memo !== undefined) {
      if (
        typeof record.memo !== 'string' ||
        record.memo.length > this.config.maxMemoLength
      ) {
        throw new WalletError(
          'INVALID_MEMO',
          'Transaction memo is invalid or too long.'
        );
      }
    }

    if (record.error !== undefined && record.error !== null) {
      if (typeof record.error !== 'string') {
        throw new WalletError(
          'INVALID_TRANSACTION_ERROR',
          'Transaction error must be a string.'
        );
      }
    }

    return normalized;
  }

  _assertUniqueIds(records) {
    const ids = new Set();

    for (const record of records) {
      if (ids.has(record.id)) {
        throw new WalletError(
          'DUPLICATE_TRANSACTION',
          'Stored history contains duplicate transaction IDs.'
        );
      }

      ids.add(record.id);
    }
  }

  _assertUniqueHashes(records) {
    const hashes = new Set();
    for (const record of records) {
      if (!record.hash) continue;
      if (hashes.has(record.hash)) {
        throw new WalletError(
          'DUPLICATE_TRANSACTION_HASH',
          'Stored history contains duplicate blockchain hashes.'
        );
      }
      hashes.add(record.hash);
    }
  }

  _validateId(id) {
    if (
      typeof id !== 'string' ||
      !id.trim() ||
      id.length > 128
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_ID',
        'A valid transaction ID is required.'
      );
    }
  }

  _assertInitialized() {
    if (!this._initialized) {
      throw new WalletError(
        'HISTORY_NOT_INITIALIZED',
        'Call initialize() before using transaction history.'
      );
    }
  }

  async _persist(nextRecords) {
    await this.storage.save(nextRecords);

    this._records = nextRecords;
  }

  _clone(value) {
    return structuredClone(value);
  }

  _runExclusive(operation) {
    const result = this._queue.then(operation, operation);

    this._queue = result.then(
      () => undefined,
      () => undefined
    );

    return result;
  }
}

module.exports = {
  TransactionHistory,
  TRANSACTION_STATUSES,
  DEFAULTS,
};
