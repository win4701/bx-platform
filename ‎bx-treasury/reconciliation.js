
'use strict';

/**
 * BXS Network — Treasury Reconciliation
 * File: bx-treasury/reconciliation.js
 * Version: 3.0.0
 *
 * Compares internal treasury balances against authoritative balances.
 *
 * IMPORTANT:
 * This module detects discrepancies. It does not automatically
 * move funds or modify account balances.
 */

const crypto = require('crypto');

const VERSION = '3.0.0';

const STATUS = Object.freeze({
  MATCHED: 'MATCHED',
  DISCREPANCY: 'DISCREPANCY',
  MISSING_INTERNAL: 'MISSING_INTERNAL',
  MISSING_EXTERNAL: 'MISSING_EXTERNAL',
  INVALID_DATA: 'INVALID_DATA',
  ERROR: 'ERROR'
});

class ReconciliationError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'ReconciliationError';
    this.code = options.code || 'RECONCILIATION_ERROR';
    this.cause = options.cause;
  }
}

function toBigInt(value, fieldName) {
  try {
    const result = BigInt(value);

    if (result < 0n) {
      throw new Error('Negative amounts are not allowed.');
    }

    return result;
  } catch (error) {
    throw new ReconciliationError(
      `Invalid amount for ${fieldName}.`,
      {
        code: 'INVALID_AMOUNT',
        cause: error
      }
    );
  }
}

function createSnapshotHash(snapshot) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(snapshot))
    .digest('hex');
}

function normalizeRecord(record, source) {
  if (!record || typeof record !== 'object') {
    throw new ReconciliationError(
      `Invalid record from ${source}.`,
      { code: 'INVALID_RECORD' }
    );
  }

  const id = record.id || record.accountId ||
    record.vaultId || record.reserveId;

  if (!id) {
    throw new ReconciliationError(
      `Record from ${source} has no identifier.`,
      { code: 'MISSING_IDENTIFIER' }
    );
  }

  return {
    id: String(id),
    balance: toBigInt(record.balance, `${source}.${id}`).toString(),
    currency: String(record.currency || 'BXS'),
    frozen: Boolean(record.frozen),
    source
  };
}

function compareRecords(internalRecords, externalRecords) {
  const internalMap = new Map(
    internalRecords.map(record => [record.id, record])
  );

  const externalMap = new Map(
    externalRecords.map(record => [record.id, record])
  );

  const ids = new Set([
    ...internalMap.keys(),
    ...externalMap.keys()
  ]);

  const results = [];

  for (const id of ids) {
    const internal = internalMap.get(id);
    const external = externalMap.get(id);

    if (!internal) {
      results.push({
        id,
        status: STATUS.MISSING_INTERNAL,
        internalBalance: null,
        externalBalance: external.balance,
        difference: null,
        currency: external.currency
      });

      continue;
    }

    if (!external) {
      results.push({
        id,
        status: STATUS.MISSING_EXTERNAL,
        internalBalance: internal.balance,
        externalBalance: null,
        difference: null,
        currency: internal.currency
      });

      continue;
    }

    if (internal.currency !== external.currency) {
      results.push({
        id,
        status: STATUS.INVALID_DATA,
        reason: 'CURRENCY_MISMATCH',
        internalBalance: internal.balance,
        externalBalance: external.balance,
        difference: null,
        currency: null
      });

      continue;
    }

    const internalBalance = BigInt(internal.balance);
    const externalBalance = BigInt(external.balance);
    const difference = internalBalance - externalBalance;

    results.push({
      id,
      status: difference === 0n
        ? STATUS.MATCHED
        : STATUS.DISCREPANCY,
      internalBalance: internal.balance,
      externalBalance: external.balance,
      difference: difference.toString(),
      currency: internal.currency
    });
  }

  return results;
}

class Reconciliation {
  constructor(options = {}) {
    this.persistence = options.persistence || null;

    this.getInternalBalances =
      options.getInternalBalances || null;

    this.getExternalBalances =
      options.getExternalBalances || null;

    this.audit = options.audit || null;

    this.running = false;
    this.lastReport = null;
  }

  _validateDependencies() {
    if (typeof this.getInternalBalances !== 'function') {
      throw new ReconciliationError(
        'getInternalBalances provider is required.'
      );
    }

    if (typeof this.getExternalBalances !== 'function') {
      throw new ReconciliationError(
        'getExternalBalances provider is required.'
      );
    }
  }

  async reconcile(options = {}) {
    if (this.running) {
      throw new ReconciliationError(
        'A reconciliation is already running.',
        { code: 'RECONCILIATION_IN_PROGRESS' }
      );
    }

    this._validateDependencies();

    this.running = true;

    const startedAt = new Date().toISOString();

    try {
      const [internalRaw, externalRaw] = await Promise.all([
        this.getInternalBalances(options),
        this.getExternalBalances(options)
      ]);

      if (
        !Array.isArray(internalRaw) ||
        !Array.isArray(externalRaw)
      ) {
        throw new ReconciliationError(
          'Balance providers must return arrays.'
        );
      }

      const internal = internalRaw.map(record =>
        normalizeRecord(record, 'internal')
      );

      const external = externalRaw.map(record =>
        normalizeRecord(record, 'external')
      );

      const results = compareRecords(internal, external);

      const summary = {
        total: results.length,
        matched: 0,
        discrepancies: 0,
        missingInternal: 0,
        missingExternal: 0,
        invalid: 0
      };

      for (const result of results) {
        switch (result.status) {
          case STATUS.MATCHED:
            summary.matched++;
            break;

          case STATUS.DISCREPANCY:
            summary.discrepancies++;
            break;

          case STATUS.MISSING_INTERNAL:
            summary.missingInternal++;
            break;

          case STATUS.MISSING_EXTERNAL:
            summary.missingExternal++;
            break;

          case STATUS.INVALID_DATA:
            summary.invalid++;
            break;
        }
      }

      const report = {
        id: crypto.randomUUID(),
        version: VERSION,
        startedAt,
        completedAt: new Date().toISOString(),
        status: (
          summary.discrepancies === 0 &&
          summary.missingInternal === 0 &&
          summary.missingExternal === 0 &&
          summary.invalid === 0
        ) ? 'MATCHED' : 'REVIEW_REQUIRED',
        summary,
        results
      };

      report.hash = createSnapshotHash(report);

      if (this.persistence) {
        if (typeof this.persistence.saveReconciliation !== 'function') {
          throw new ReconciliationError(
            'Persistence adapter does not implement saveReconciliation().'
          );
        }

        await this.persistence.saveReconciliation(report);
      }

      if (this.audit && typeof this.audit.record === 'function') {
        await this.audit.record({
          action: 'TREASURY_RECONCILIATION_COMPLETED',
          entityId: report.id,
          details: {
            status: report.status,
            summary: report.summary,
            hash: report.hash
          }
        });
      } else if (this.audit && typeof this.audit.appendAudit === 'function') {
        await this.audit.appendAudit({
          action: 'TREASURY_RECONCILIATION_COMPLETED',
          entityId: report.id,
          details: {
            status: report.status,
            summary: report.summary,
            hash: report.hash
          }
        });
      }

      this.lastReport = report;

      return structuredClone(report);
    } catch (error) {
      throw error instanceof ReconciliationError
        ? error
        : new ReconciliationError(
            'Treasury reconciliation failed.',
            {
              code: 'RECONCILIATION_FAILED',
              cause: error
            }
          );
    } finally {
      this.running = false;
    }
  }

  getLastReport() {
    return this.lastReport
      ? structuredClone(this.lastReport)
      : null;
  }

  async health() {
    return {
      version: VERSION,
      running: this.running,
      hasInternalProvider:
        typeof this.getInternalBalances === 'function',
      hasExternalProvider:
        typeof this.getExternalBalances === 'function',
      hasPersistence: Boolean(this.persistence),
      lastReportAt: this.lastReport?.completedAt || null,
      lastReportStatus: this.lastReport?.status || null
    };
  }
}

module.exports = {
  VERSION,
  STATUS,
  Reconciliation,
  ReconciliationError,
  compareRecords,
  normalizeRecord
};
