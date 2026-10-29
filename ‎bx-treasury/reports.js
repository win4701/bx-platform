
'use strict';

/**
 * BXS Network — Treasury Reports
 * File: bx-treasury/reports.js
 * Version: 3.0.0
 *
 * Generates financial and operational treasury reports.
 *
 * Amounts are represented as integer strings to avoid
 * JavaScript floating-point precision issues.
 *
 * This module is read-only. It never moves funds.
 */

const crypto = require('crypto');

const VERSION = '3.0.0';

const REPORT_TYPES = Object.freeze({
  OVERVIEW: 'OVERVIEW',
  BALANCES: 'BALANCES',
  WITHDRAWALS: 'WITHDRAWALS',
  RESERVES: 'RESERVES',
  RECONCILIATION: 'RECONCILIATION',
  AUDIT: 'AUDIT'
});

class TreasuryReportError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'TreasuryReportError';
    this.code = options.code || 'REPORT_ERROR';
    this.cause = options.cause;
  }
}

function toBigInt(value, field = 'amount') {
  try {
    const amount = BigInt(value);

    if (amount < 0n) {
      throw new Error('Negative amount.');
    }

    return amount;
  } catch (error) {
    throw new TreasuryReportError(
      `Invalid ${field}.`,
      {
        code: 'INVALID_REPORT_AMOUNT',
        cause: error
      }
    );
  }
}

function sumAmounts(records, field = 'balance') {
  return records.reduce(
    (total, record) =>
      total + toBigInt(record[field] ?? '0', field),
    0n
  ).toString();
}

function dateRange(options = {}) {
  const to = options.to
    ? new Date(options.to)
    : new Date();

  const from = options.from
    ? new Date(options.from)
    : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from > to
  ) {
    throw new TreasuryReportError(
      'Invalid report date range.',
      { code: 'INVALID_DATE_RANGE' }
    );
  }

  return {
    from: from.toISOString(),
    to: to.toISOString()
  };
}

function createReportHash(report) {
  const payload = { ...report };
  delete payload.hash;

  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
}

class TreasuryReports {
  constructor(options = {}) {
    this.treasury = options.treasury || null;
    this.persistence = options.persistence || null;
    this.reconciliation = options.reconciliation || null;
    this.audit = options.audit || null;

    this.currency = options.currency || 'BXS';
    this.network = options.network || 'mainnet';

    this.maxRecords = options.maxRecords || 1000;
  }

  _validateType(type) {
    if (!Object.values(REPORT_TYPES).includes(type)) {
      throw new TreasuryReportError(
        `Unsupported report type: ${type}`,
        { code: 'UNSUPPORTED_REPORT_TYPE' }
      );
    }
  }

  async _getVaults() {
    if (!this.treasury?.vault) {
      return [];
    }

    if (typeof this.treasury.vault.list === 'function') {
      return this.treasury.vault.list();
    }

    return [];
  }

  async _getReserves() {
    if (!this.treasury?.reserve) {
      return [];
    }

    if (typeof this.treasury.reserve.list === 'function') {
      return this.treasury.reserve.list();
    }

    return [];
  }

  async _getWithdrawals(options = {}) {
    if (typeof this.persistence?.listWithdrawals !== 'function') {
      return [];
    }

    return this.persistence.listWithdrawals({
      from: options.from,
      to: options.to,
      limit: this.maxRecords
    });
  }

  async _getAuditEvents(options = {}) {
    if (typeof this.persistence?.listAudit !== 'function') {
      return [];
    }

    return this.persistence.listAudit({
      from: options.from,
      to: options.to,
      limit: this.maxRecords
    });
  }

  async overview(options = {}) {
    const [vaults, reserves, withdrawals] = await Promise.all([
      this._getVaults(),
      this._getReserves(),
      this._getWithdrawals(options)
    ]);

    const vaultBalance = sumAmounts(vaults);
    const reserveBalance = sumAmounts(reserves);

    const pendingWithdrawals = withdrawals.filter(
      item => item.status === 'PENDING'
    );

    const executedWithdrawals = withdrawals.filter(
      item => item.status === 'EXECUTED'
    );

    return {
      type: REPORT_TYPES.OVERVIEW,
      currency: this.currency,
      network: this.network,
      generatedAt: new Date().toISOString(),

      balances: {
        vaults: vaultBalance,
        reserves: reserveBalance,
        total: (
          BigInt(vaultBalance) + BigInt(reserveBalance)
        ).toString()
      },

      withdrawals: {
        total: withdrawals.length,
        pending: pendingWithdrawals.length,
        executed: executedWithdrawals.length,
        executedAmount: sumAmounts(
          executedWithdrawals,
          'amount'
        )
      }
    };
  }

  async balances() {
    const [vaults, reserves] = await Promise.all([
      this._getVaults(),
      this._getReserves()
    ]);

    return {
      type: REPORT_TYPES.BALANCES,
      currency: this.currency,
      generatedAt: new Date().toISOString(),

      vaults: vaults.map(item => ({
        id: item.id || item.vaultId,
        balance: toBigInt(item.balance ?? '0').toString(),
        frozen: Boolean(item.frozen)
      })),

      reserves: reserves.map(item => ({
        id: item.id || item.reserveId,
        balance: toBigInt(item.balance ?? '0').toString(),
        locked: Boolean(item.locked)
      })),

      totals: {
        vaults: sumAmounts(vaults),
        reserves: sumAmounts(reserves)
      }
    };
  }

  async withdrawals(options = {}) {
    const range = dateRange(options);
    const records = await this._getWithdrawals(range);

    const summary = {
      total: records.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      executed: 0,
      cancelled: 0,
      failed: 0,
      totalAmount: '0',
      executedAmount: '0'
    };

    let totalAmount = 0n;
    let executedAmount = 0n;

    for (const record of records) {
      const amount = toBigInt(record.amount ?? '0');

      totalAmount += amount;

      switch (record.status) {
        case 'PENDING':
          summary.pending++;
          break;
        case 'APPROVED':
          summary.approved++;
          break;
        case 'REJECTED':
          summary.rejected++;
          break;
        case 'EXECUTED':
          summary.executed++;
          executedAmount += amount;
          break;
        case 'CANCELLED':
          summary.cancelled++;
          break;
        case 'FAILED':
          summary.failed++;
          break;
      }
    }

    summary.totalAmount = totalAmount.toString();
    summary.executedAmount = executedAmount.toString();

    return {
      type: REPORT_TYPES.WITHDRAWALS,
      currency: this.currency,
      generatedAt: new Date().toISOString(),
      range,
      summary,
      records
    };
  }

  async reserves() {
    const records = await this._getReserves();

    return {
      type: REPORT_TYPES.RESERVES,
      currency: this.currency,
      generatedAt: new Date().toISOString(),

      summary: {
        count: records.length,
        locked: records.filter(item => item.locked).length,
        unlocked: records.filter(item => !item.locked).length,
        totalBalance: sumAmounts(records)
      },

      records: records.map(item => ({
        id: item.id || item.reserveId,
        balance: toBigInt(item.balance ?? '0').toString(),
        locked: Boolean(item.locked),
        metadata: item.metadata || {}
      }))
    };
  }

  async reconciliationReport() {
    if (!this.reconciliation) {
      throw new TreasuryReportError(
        'Reconciliation service is not configured.',
        { code: 'RECONCILIATION_NOT_CONFIGURED' }
      );
    }

    const report = this.reconciliation.getLastReport?.();

    if (!report) {
      throw new TreasuryReportError(
        'No reconciliation report is available.',
        { code: 'RECONCILIATION_REPORT_NOT_FOUND' }
      );
    }

    return {
      type: REPORT_TYPES.RECONCILIATION,
      generatedAt: new Date().toISOString(),
      report
    };
  }

  async auditReport(options = {}) {
    const range = dateRange(options);
    const events = await this._getAuditEvents(range);

    return {
      type: REPORT_TYPES.AUDIT,
      generatedAt: new Date().toISOString(),
      range,
      summary: {
        totalEvents: events.length
      },
      events
    };
  }

  async generate(type, options = {}) {
    this._validateType(type);

    let data;

    switch (type) {
      case REPORT_TYPES.OVERVIEW:
        data = await this.overview(options);
        break;

      case REPORT_TYPES.BALANCES:
        data = await this.balances(options);
        break;

      case REPORT_TYPES.WITHDRAWALS:
        data = await this.withdrawals(options);
        break;

      case REPORT_TYPES.RESERVES:
        data = await this.reserves(options);
        break;

      case REPORT_TYPES.RECONCILIATION:
        data = await this.reconciliationReport(options);
        break;

      case REPORT_TYPES.AUDIT:
        data = await this.auditReport(options);
        break;

      default:
        throw new TreasuryReportError(
          'Unsupported report type.'
        );
    }

    const report = {
      id: crypto.randomUUID(),
      version: VERSION,
      ...data
    };

    report.hash = createReportHash(report);

    return report;
  }

  async health() {
    return {
      version: VERSION,
      persistenceAvailable: Boolean(this.persistence),
      treasuryAvailable: Boolean(this.treasury),
      reconciliationAvailable: Boolean(this.reconciliation),
      auditAvailable: Boolean(this.audit),
      supportedReports: Object.values(REPORT_TYPES)
    };
  }
}

module.exports = {
  VERSION,
  REPORT_TYPES,
  TreasuryReportError,
  TreasuryReports,
  sumAmounts,
  dateRange,
  createReportHash
};
