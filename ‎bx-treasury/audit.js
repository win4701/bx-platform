
'use strict';

/**
 * BXS Network — Audit Engine
 * File: bx-treasury/audit.js
 * Version: 3.2.0
 *
 * Features:
 * - SHA-256 hash chain
 * - Canonical JSON serialization
 * - Immutable-style log snapshots
 * - Chain integrity verification
 * - Validated imports
 * - Safe event notifications
 * - Bounded storage with fail-closed behavior
 * - Extended audit metadata
 *
 * IMPORTANT:
 * - Storage is in-memory only.
 * - Logs are lost on process restart unless exported.
 * - Persistence is not automatically enabled.
 * - This is not a tamper-proof financial audit system.
 */

const crypto = require('crypto');
const EventEmitter = require('events');

const VERSION = '3.2.0';
const GENESIS_HASH = 'GENESIS';

class AuditEngine extends EventEmitter {
  constructor(options = {}) {
    super();

    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options)
    ) {
      throw new TypeError('Invalid audit options.');
    }

    this.logs = [];

    this.config = options.config || {};

    const configuredMax =
      this.config?.AUDIT?.MAX_LOGS ??
      options.maxLogs ??
      100000;

    const maxLogs = Number(configuredMax);

    if (
      !Number.isSafeInteger(maxLogs) ||
      maxLogs < 1
    ) {
      throw new Error(
        'Invalid AUDIT.MAX_LOGS configuration.'
      );
    }

    this.maxLogs = maxLogs;
    this.storageMode = 'IN_MEMORY_ONLY';
    this.createdAt = Date.now();

    this._recording = false;
  }

  /*
   * CANONICAL JSON
   *
   * Sort object keys recursively so equivalent objects
   * produce the same serialized representation.
   */

  _canonicalize(value) {
    if (value === null || typeof value !== 'object') {
      if (
        typeof value === 'number' &&
        !Number.isFinite(value)
      ) {
        throw new TypeError(
          'Non-finite numbers are not allowed in audit data.'
        );
      }

      if (
        typeof value === 'undefined' ||
        typeof value === 'function' ||
        typeof value === 'symbol' ||
        typeof value === 'bigint'
      ) {
        throw new TypeError(
          'Unsupported value in audit data.'
        );
      }

      return value;
    }

    if (Array.isArray(value)) {
      return value.map(item => this._canonicalize(item));
    }

    const prototype = Object.getPrototypeOf(value);

    if (
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      throw new TypeError(
        'Audit metadata must contain plain objects.'
      );
    }

    const result = {};

    for (const key of Object.keys(value).sort()) {
      result[key] = this._canonicalize(value[key]);
    }

    return result;
  }

  _stableStringify(value) {
    return JSON.stringify(this._canonicalize(value));
  }

  _clone(value) {
    if (value === null || value === undefined) {
      return value;
    }

    return JSON.parse(this._stableStringify(value));
  }

  /*
   * SAFE EVENT NOTIFICATIONS
   */

  _emitSafe(event, payload) {
    for (const listener of this.rawListeners(event)) {
      try {
        listener.call(this, payload);
      } catch (_) {
        // Listener failures must not invalidate audit records.
      }
    }
  }

  /*
   * HASHING
   */

  hash(payload) {
    return crypto
      .createHash('sha256')
      .update(this._stableStringify(payload))
      .digest('hex');
  }

  _hashable(entry) {
    return {
      id: entry.id,
      type: entry.type,
      actor: entry.actor,
      target: entry.target,
      amount: entry.amount,
      metadata: entry.metadata,
      timestamp: entry.timestamp,
      previousHash: entry.previousHash
    };
  }

  /*
   * VALIDATION
   */

  _validateEntry(entry, index, previousHash) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      Array.isArray(entry)
    ) {
      throw new Error(
        `Invalid audit entry at index ${index}.`
      );
    }

    if (
      typeof entry.id !== 'string' ||
      !entry.id.trim() ||
      typeof entry.type !== 'string' ||
      !entry.type.trim() ||
      typeof entry.actor !== 'string' ||
      !Number.isSafeInteger(entry.timestamp) ||
      entry.timestamp < 0 ||
      typeof entry.previousHash !== 'string' ||
      typeof entry.hash !== 'string'
    ) {
      throw new Error(
        `Malformed audit entry at index ${index}.`
      );
    }

    if (entry.previousHash !== previousHash) {
      throw new Error(
        `Broken audit chain at index ${index}.`
      );
    }

    if (
      entry.metadata === null ||
      typeof entry.metadata !== 'object' ||
      Array.isArray(entry.metadata)
    ) {
      throw new Error(
        `Invalid audit metadata at index ${index}.`
      );
    }

    const expectedHash = this.hash(
      this._hashable(entry)
    );

    if (expectedHash !== entry.hash) {
      throw new Error(
        `Invalid audit hash at index ${index}.`
      );
    }

    return true;
  }

  /*
   * RECORD
   */

  async record(event = {}) {
    if (
      !event ||
      typeof event !== 'object' ||
      Array.isArray(event)
    ) {
      throw new TypeError('Invalid audit event.');
    }

    if (this._recording) {
      throw new Error(
        'Another audit record operation is in progress.'
      );
    }

    if (this.logs.length >= this.maxLogs) {
      throw new Error(
        'Audit log capacity reached.'
      );
    }

    this._recording = true;

    try {
      const previousHash =
        this.logs.length > 0
          ? this.logs[this.logs.length - 1].hash
          : GENESIS_HASH;

      const timestamp =
        event.timestamp === undefined
          ? Date.now()
          : event.timestamp;

      if (
        !Number.isSafeInteger(timestamp) ||
        timestamp < 0
      ) {
        throw new TypeError('Invalid audit timestamp.');
      }

      const metadata = {
        ...(event.metadata || {})
      };

      // Preserve additional event fields without losing
      // request identifiers or allocation information.
      const reserved = new Set([
        'id',
        'type',
        'actor',
        'target',
        'amount',
        'metadata',
        'timestamp',
        'previousHash',
        'hash'
      ]);

      for (const [key, value] of Object.entries(event)) {
        if (!reserved.has(key)) {
          metadata[key] = value;
        }
      }

      const entry = {
        id: crypto.randomUUID(),

        type: String(event.type || 'UNKNOWN'),

        actor: String(event.actor || 'SYSTEM'),

        target: event.target ?? null,

        amount: event.amount === undefined ||
          event.amount === null
          ? null
          : String(event.amount),

        metadata: this._clone(metadata),

        timestamp,

        previousHash
      };

      entry.hash = this.hash(
        this._hashable(entry)
      );

      // Validate before committing to the in-memory chain.
      this._validateEntry(
        entry,
        this.logs.length,
        previousHash
      );

      this.logs.push(entry);

      const snapshot = this._clone(entry);

      this._emitSafe(
        'audit.recorded',
        snapshot
      );

      return snapshot;
    } finally {
      this._recording = false;
    }
  }

  /*
   * GET
   */

  get(logId) {
    if (typeof logId !== 'string' || !logId.trim()) {
      return null;
    }

    const entry = this.logs.find(
      log => log.id === logId
    );

    return entry
      ? this._clone(entry)
      : null;
  }

  /*
   * SEARCH
   */

  search(filters = {}) {
    if (
      !filters ||
      typeof filters !== 'object' ||
      Array.isArray(filters)
    ) {
      throw new TypeError(
        'Invalid audit search filters.'
      );
    }

    const from = filters.from === undefined
      ? null
      : Number(filters.from);

    const to = filters.to === undefined
      ? null
      : Number(filters.to);

    if (
      from !== null &&
      (!Number.isFinite(from) || from < 0)
    ) {
      throw new TypeError('Invalid audit from filter.');
    }

    if (
      to !== null &&
      (!Number.isFinite(to) || to < 0)
    ) {
      throw new TypeError('Invalid audit to filter.');
    }

    const results = this.logs.filter(log => {
      if (filters.type && log.type !== filters.type) {
        return false;
      }

      if (filters.actor && log.actor !== filters.actor) {
        return false;
      }

      if (
        filters.target !== undefined &&
        log.target !== filters.target
      ) {
        return false;
      }

      if (from !== null && log.timestamp < from) {
        return false;
      }

      if (to !== null && log.timestamp > to) {
        return false;
      }

      return true;
    });

    return results.map(log => this._clone(log));
  }

  /*
   * RECENT
   */

  recent(limit = 100) {
    const safeLimit = Number(limit);

    if (
      !Number.isSafeInteger(safeLimit) ||
      safeLimit < 0
    ) {
      throw new TypeError(
        'Invalid audit recent limit.'
      );
    }

    if (safeLimit === 0) {
      return [];
    }

    return this.logs
      .slice(-safeLimit)
      .reverse()
      .map(log => this._clone(log));
  }

  /*
   * VERIFY CHAIN
   */

  verify() {
    let previousHash = GENESIS_HASH;

    const seenIds = new Set();

    for (let i = 0; i < this.logs.length; i++) {
      const current = this.logs[i];

      try {
        this._validateEntry(
          current,
          i,
          previousHash
        );
      } catch (_) {
        return false;
      }

      if (seenIds.has(current.id)) {
        return false;
      }

      seenIds.add(current.id);

      previousHash = current.hash;
    }

    return true;
  }

  /*
   * LAST HASH
   */

  getLastHash() {
    if (!this.verify()) {
      throw new Error(
        'Cannot read last hash from an invalid audit chain.'
      );
    }

    return this.logs.length > 0
      ? this.logs[this.logs.length - 1].hash
      : GENESIS_HASH;
  }

  /*
   * EXPORT
   */

  export() {
    if (!this.verify()) {
      throw new Error(
        'Cannot export an invalid audit chain.'
      );
    }

    return JSON.stringify(
      this.logs,
      null,
      2
    );
  }

  /*
   * IMPORT
   */

  import(payload) {
    if (typeof payload !== 'string') {
      throw new TypeError(
        'Audit import payload must be a JSON string.'
      );
    }

    let imported;

    try {
      imported = JSON.parse(payload);
    } catch (_) {
      throw new Error('Invalid audit JSON payload.');
    }

    if (!Array.isArray(imported)) {
      throw new Error(
        'Invalid audit file: expected an array.'
      );
    }

    if (imported.length > this.maxLogs) {
      throw new Error(
        'Imported audit log exceeds configured capacity.'
      );
    }

    let previousHash = GENESIS_HASH;

    const seenIds = new Set();

    for (let i = 0; i < imported.length; i++) {
      const entry = imported[i];

      this._validateEntry(
        entry,
        i,
        previousHash
      );

      if (seenIds.has(entry.id)) {
        throw new Error(
          `Duplicate audit ID at index ${i}.`
        );
      }

      seenIds.add(entry.id);
      previousHash = entry.hash;
    }

    // Replace existing records only after full validation.
    this.logs = this._clone(imported);

    this._emitSafe('audit.imported', {
      count: this.logs.length,
      timestamp: Date.now()
    });

    return true;
  }

  /*
   * REPORT
   */

  report() {
    const grouped = {};

    for (const log of this.logs) {
      grouped[log.type] =
        (grouped[log.type] || 0) + 1;
    }

    return {
      version: VERSION,
      totalLogs: this.logs.length,
      verified: this.verify(),
      capacity: this.maxLogs,
      remainingCapacity:
        this.maxLogs - this.logs.length,
      events: grouped,
      generatedAt: Date.now()
    };
  }

  /*
   * STATISTICS
   */

  statistics() {
    return {
      version: VERSION,
      logs: this.logs.length,
      verified: this.verify(),
      latest:
        this.logs.length > 0
          ? this.logs[this.logs.length - 1].timestamp
          : null,
      lastHash:
        this.logs.length > 0
          ? this.logs[this.logs.length - 1].hash
          : GENESIS_HASH,
      storageMode: this.storageMode,
      durable: false
    };
  }

  /*
   * HEALTH
   */

  health() {
    const verified = this.verify();

    return {
      online: true,
      verified,
      logs: this.logs.length,
      capacity: this.maxLogs,
      remainingCapacity:
        this.maxLogs - this.logs.length,
      storageMode: this.storageMode,
      durable: false,
      timestamp: Date.now()
    };
  }
}

module.exports = AuditEngine;
