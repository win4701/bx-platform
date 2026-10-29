
'use strict';

/**
 * BXS Network — Treasury State Engine
 * File: bx-treasury/state.js
 * Version: 3.1.0
 *
 * Responsibilities:
 * - Manage treasury allocation balances.
 * - Track allocation operations.
 * - Use integer-only financial amounts.
 * - Prevent negative balances.
 * - Prevent unsafe number calculations.
 * - Provide safe public snapshots.
 * - Track state and operation versions.
 * - Emit safe operation events.
 *
 * IMPORTANT:
 * - Storage is in-memory only.
 * - Allocations are accounting records.
 * - Allocations are NOT proof that funds were received.
 * - Atomicity applies only within this Node.js process.
 */

const EventEmitter = require('events');
const crypto = require('crypto');

const VERSION = '3.1.0';

class TreasuryStateEngine extends EventEmitter {
  constructor(options = {}) {
    super();

    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options)
    ) {
      throw new TypeError('Invalid Treasury state options.');
    }

    this.allocations = new Map();
    this.operations = [];

    this.config = options.config || {};

    this.createdAt = Date.now();
    this.updatedAt = this.createdAt;

    this.version = VERSION;
    this.stateVersion = 0;

    // Separate operation and event sequences.
    this.operationSequence = 0;
    this.eventSequence = 0;

    this.storageMode = 'IN_MEMORY_ONLY';

    this.maxOperations = this._getMaxOperations();
  }

  /*
   * CONFIGURATION
   */

  _getMaxOperations() {
    const configured =
      this.config?.TREASURY?.STATE_MAX_OPERATIONS ??
      100000;

    const value = Number(configured);

    if (
      !Number.isSafeInteger(value) ||
      value < 1
    ) {
      throw new Error(
        'Invalid TREASURY.STATE_MAX_OPERATIONS configuration.'
      );
    }

    return value;
  }

  /*
   * VALIDATION
   */

  _validateAllocation(allocation) {
    if (
      typeof allocation !== 'string' ||
      !allocation.trim()
    ) {
      throw new TypeError(
        'Allocation name is required.'
      );
    }

    return allocation.trim();
  }

  _normalizeAmount(amount, allowZero = true) {
    if (
      typeof amount !== 'string' &&
      typeof amount !== 'number' &&
      typeof amount !== 'bigint'
    ) {
      throw new TypeError(
        'Amount must be an integer.'
      );
    }

    if (
      typeof amount === 'number' &&
      !Number.isSafeInteger(amount)
    ) {
      throw new TypeError(
        'Unsafe number: use an integer string or BigInt.'
      );
    }

    const value = String(amount);

    if (!/^(0|[1-9][0-9]*)$/.test(value)) {
      throw new TypeError(
        'Invalid amount: expected a non-negative integer in base units.'
      );
    }

    const parsed = BigInt(value);

    if (!allowZero && parsed === 0n) {
      throw new RangeError(
        'Amount must be greater than zero.'
      );
    }

    return parsed;
  }

  /*
   * Metadata is intentionally restricted to JSON-safe values.
   * This avoids circular references, BigInt, functions,
   * undefined values, and unexpected object instances.
   */

  _validateMetadataValue(value, depth = 0) {
    if (depth > 20) {
      throw new TypeError(
        'Metadata nesting limit exceeded.'
      );
    }

    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean'
    ) {
      return value;
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new TypeError(
          'Metadata numbers must be finite.'
        );
      }

      return value;
    }

    if (Array.isArray(value)) {
      return value.map(item =>
        this._validateMetadataValue(item, depth + 1)
      );
    }

    if (typeof value === 'object') {
      const prototype = Object.getPrototypeOf(value);

      if (
        prototype !== Object.prototype &&
        prototype !== null
      ) {
        throw new TypeError(
          'Metadata objects must be plain objects.'
        );
      }

      const result = {};

      for (const key of Object.keys(value)) {
        result[key] = this._validateMetadataValue(
          value[key],
          depth + 1
        );
      }

      return result;
    }

    throw new TypeError(
      'Metadata contains an unsupported value.'
    );
  }

  _validateMetadata(metadata) {
    if (
      metadata === undefined ||
      metadata === null
    ) {
      return {};
    }

    if (
      typeof metadata !== 'object' ||
      Array.isArray(metadata)
    ) {
      throw new TypeError(
        'Metadata must be an object.'
      );
    }

    return this._validateMetadataValue(metadata);
  }

  _clone(value) {
    if (
      value === null ||
      value === undefined
    ) {
      return value;
    }

    return JSON.parse(JSON.stringify(value));
  }

  _getAllocation(name) {
    const allocation = this._validateAllocation(name);
    const record = this.allocations.get(allocation);

    if (!record) {
      throw new Error(
        'Treasury allocation not found.'
      );
    }

    return record;
  }

  _touch(record = null) {
    const now = Date.now();

    this.updatedAt = now;
    this.stateVersion += 1;

    if (record) {
      record.updatedAt = now;
      record.version += 1;
    }
  }

  /*
   * SAFE EVENT EMISSION
   */

  _emitSafe(event, payload) {
    this.eventSequence += 1;

    const eventData = Object.freeze({
      ...payload,
      sequence: this.eventSequence,
      timestamp: Date.now()
    });

    for (const listener of this.rawListeners(event)) {
      try {
        listener.call(this, eventData);
      } catch (error) {
        try {
          super.emit('state.listener.error', {
            event,
            message: error.message
          });
        } catch (_) {
          // Listener failures cannot reverse committed state.
        }
      }
    }
  }

  /*
   * OPERATION HISTORY
   */

  _assertOperationCapacity() {
    if (this.operations.length >= this.maxOperations) {
      throw new Error(
        'Treasury state operation history capacity reached.'
      );
    }
  }

  _recordOperation(type, allocation, amount, metadata = {}) {
    this._assertOperationCapacity();

    const operation = {
      id: crypto.randomUUID(),
      type,
      allocation,
      amount: String(amount),
      metadata: this._clone(metadata),
      timestamp: Date.now(),
      sequence: this.operationSequence + 1
    };

    this.operationSequence += 1;

    this.operations.push(operation);

    return this._clone(operation);
  }

  /*
   * SNAPSHOT
   */

  _snapshot(record) {
    return {
      name: record.name,
      balance: record.balance,
      metadata: this._clone(record.metadata),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      version: record.version
    };
  }

  /*
   * ALLOCATE
   */

  allocate(allocation, amount, metadata = {}) {
    const name = this._validateAllocation(allocation);

    const value = this._normalizeAmount(
      amount,
      false
    );

    const details = this._validateMetadata(metadata);

    if (this.allocations.has(name)) {
      throw new Error(
        'Treasury allocation already exists.'
      );
    }

    this._assertOperationCapacity();

    const now = Date.now();

    const record = {
      name,
      balance: value.toString(),
      metadata: details,
      createdAt: now,
      updatedAt: now,
      version: 1
    };

    const operation = this._recordOperation(
      'ALLOCATION_CREATED',
      name,
      value,
      details
    );

    this.allocations.set(name, record);

    this._touch();

    this._emitSafe('state.allocated', {
      operationId: operation.id,
      allocation: name,
      amount: value.toString(),
      balance: record.balance
    });

    return this._snapshot(record);
  }

  /*
   * DEPOSIT
   */

  deposit(allocation, amount, metadata = {}) {
    const record = this._getAllocation(allocation);

    const value = this._normalizeAmount(
      amount,
      false
    );

    const details = this._validateMetadata(metadata);

    this._assertOperationCapacity();

    const current = BigInt(record.balance);
    const next = current + value;

    const operation = this._recordOperation(
      'ALLOCATION_DEPOSIT',
      record.name,
      value,
      details
    );

    record.balance = next.toString();

    this._touch(record);

    this._emitSafe('state.deposited', {
      operationId: operation.id,
      allocation: record.name,
      amount: value.toString(),
      balance: record.balance
    });

    return this._snapshot(record);
  }

  /*
   * RELEASE
   */

  release(allocation, amount, metadata = {}) {
    const record = this._getAllocation(allocation);

    const value = this._normalizeAmount(
      amount,
      false
    );

    const details = this._validateMetadata(metadata);

    this._assertOperationCapacity();

    const current = BigInt(record.balance);

    if (value > current) {
      throw new Error(
        'Insufficient allocation balance.'
      );
    }

    const next = current - value;

    const operation = this._recordOperation(
      'ALLOCATION_RELEASE',
      record.name,
      value,
      details
    );

    record.balance = next.toString();

    this._touch(record);

    this._emitSafe('state.released', {
      operationId: operation.id,
      allocation: record.name,
      amount: value.toString(),
      balance: record.balance
    });

    return this._snapshot(record);
  }

  /*
   * TRANSFER
   */

  transfer(
    fromAllocation,
    toAllocation,
    amount,
    metadata = {}
  ) {
    const fromName = this._validateAllocation(
      fromAllocation
    );

    const toName = this._validateAllocation(
      toAllocation
    );

    if (fromName === toName) {
      throw new Error(
        'Source and destination allocations must differ.'
      );
    }

    const source = this._getAllocation(fromName);
    const destination = this._getAllocation(toName);

    const value = this._normalizeAmount(
      amount,
      false
    );

    const details = this._validateMetadata(metadata);

    this._assertOperationCapacity();

    const sourceBalance = BigInt(source.balance);
    const destinationBalance = BigInt(destination.balance);

    if (value > sourceBalance) {
      throw new Error(
        'Insufficient source allocation balance.'
      );
    }

    const sourceNext = sourceBalance - value;
    const destinationNext = destinationBalance + value;

    const operation = this._recordOperation(
      'ALLOCATION_TRANSFER',
      fromName,
      value,
      {
        ...details,
        toAllocation: toName
      }
    );

    /*
     * Both balances are validated before either
     * balance is changed.
     *
     * Atomic only within this Node.js process.
     */

    source.balance = sourceNext.toString();
    destination.balance = destinationNext.toString();

    this._touch(source);
    this._touch(destination);

    this._emitSafe('state.transferred', {
      operationId: operation.id,
      fromAllocation: fromName,
      toAllocation: toName,
      amount: value.toString(),
      fromBalance: source.balance,
      toBalance: destination.balance
    });

    return {
      success: true,
      operationId: operation.id,
      fromAllocation: fromName,
      toAllocation: toName,
      amount: value.toString(),
      fromBalance: source.balance,
      toBalance: destination.balance
    };
  }

  /*
   * BALANCE
   */

  balance(allocation) {
    const name = this._validateAllocation(allocation);
    const record = this.allocations.get(name);

    return record ? record.balance : '0';
  }

  /*
   * GET
   */

  get(allocation) {
    const name = this._validateAllocation(allocation);
    const record = this.allocations.get(name);

    return record ? this._snapshot(record) : null;
  }

  /*
   * EXISTS
   */

  exists(allocation) {
    const name = this._validateAllocation(allocation);

    return this.allocations.has(name);
  }

  /*
   * REMOVE EMPTY ALLOCATION
   */

  remove(allocation) {
    const record = this._getAllocation(allocation);

    if (BigInt(record.balance) !== 0n) {
      throw new Error(
        'Cannot remove an allocation with a non-zero balance.'
      );
    }

    this._assertOperationCapacity();

    const operation = this._recordOperation(
      'ALLOCATION_REMOVED',
      record.name,
      '0',
      {}
    );

    this.allocations.delete(record.name);

    this._touch();

    this._emitSafe('state.removed', {
      operationId: operation.id,
      allocation: record.name
    });

    return true;
  }

  /*
   * TOTAL BALANCE
   */

  totalBalance() {
    let total = 0n;

    for (const record of this.allocations.values()) {
      total += BigInt(record.balance);
    }

    return total.toString();
  }

  /*
   * LIST ALLOCATIONS
   */

  list() {
    return Array.from(
      this.allocations.values(),
      record => this._snapshot(record)
    );
  }

  /*
   * OPERATION HISTORY
   */

  getOperations(options = {}) {
    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        'Invalid operation history options.'
      );
    }

    const limit =
      options.limit === undefined
        ? 100
        : Number(options.limit);

    if (
      !Number.isSafeInteger(limit) ||
      limit < 0
    ) {
      throw new TypeError(
        'Invalid operation history limit.'
      );
    }

    if (limit === 0) {
      return [];
    }

    let result = this.operations;

    if (options.type !== undefined) {
      if (typeof options.type !== 'string') {
        throw new TypeError('Invalid operation type filter.');
      }

      result = result.filter(
        operation => operation.type === options.type
      );
    }

    if (options.allocation !== undefined) {
      const allocation = this._validateAllocation(
        options.allocation
      );

      result = result.filter(
        operation => operation.allocation === allocation
      );
    }

    return result
      .slice(-limit)
      .reverse()
      .map(operation => this._clone(operation));
  }

  /*
   * STATISTICS
   */

  statistics() {
    let total = 0n;

    for (const record of this.allocations.values()) {
      total += BigInt(record.balance);
    }

    return {
      allocations: this.allocations.size,
      totalBalance: total.toString(),
      operations: this.operations.length,
      operationSequence: this.operationSequence,
      eventSequence: this.eventSequence,
      operationCapacity: this.maxOperations,
      stateVersion: this.stateVersion,
      version: this.version,
      storageMode: this.storageMode,
      durable: false,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  /*
   * HEALTH
   */

  health() {
    let valid = true;

    try {
      for (const record of this.allocations.values()) {
        if (
          !/^(0|[1-9][0-9]*)$/.test(record.balance)
        ) {
          valid = false;
          break;
        }

        if (BigInt(record.balance) < 0n) {
          valid = false;
          break;
        }

        if (
          !Number.isSafeInteger(record.version) ||
          record.version < 1
        ) {
          valid = false;
          break;
        }
      }

      if (
        this.operations.length > this.maxOperations ||
        this.operationSequence < this.operations.length
      ) {
        valid = false;
      }
    } catch (_) {
      valid = false;
    }

    return {
      online: true,
      valid,
      allocations: this.allocations.size,
      operations: this.operations.length,
      operationSequence: this.operationSequence,
      eventSequence: this.eventSequence,
      stateVersion: this.stateVersion,
      storageMode: this.storageMode,
      durable: false,
      timestamp: Date.now()
    };
  }
}

module.exports = TreasuryStateEngine;
