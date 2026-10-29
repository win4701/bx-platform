
'use strict';

/**
 * BXS Network — Treasury Configuration
 * File: bx-treasury/config.js
 * Version: 3.0.0
 *
 * Central configuration for the treasury module.
 *
 * IMPORTANT:
 * - Defaults are conservative development settings.
 * - In-memory storage is NOT suitable for real funds.
 * - Production secrets must be supplied through environment variables
 *   or a secure secrets manager.
 */

const DEFAULTS = Object.freeze({
  network: 'mainnet',
  currency: 'BXS',

  limits: {
    maxVaultBalance: '1000000000000000000000',
    maxTransactionAmount: '100000000000000000000',
    minTransactionAmount: '1',
    maxDailyWithdrawal: '500000000000000000000',
    maxPendingWithdrawals: 100
  },

  reserve: {
    minimumRatioBps: 2000,
    targetRatioBps: 3000,
    maximumRatioBps: 10000
  },

  multisig: {
    enabled: true,
    threshold: 2,
    signers: [],
    requireApprovalForAllWithdrawals: true
  },

  withdrawals: {
    enabled: true,
    minimumApprovals: 2,
    expirationMs: 24 * 60 * 60 * 1000,
    requireDestination: true
  },

  security: {
    emergencyLockEnabled: true,
    freezeOnAuditFailure: true,
    rejectNegativeAmounts: true,
    rejectDuplicateOperations: true
  },

  storage: {
    mode: 'memory',
    durable: false
  },

  audit: {
    enabled: true,
    required: true
  }
});

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;

  throw new TypeError(`Invalid boolean value: ${value}`);
}

function parseInteger(value, fallback, name) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed)) {
    throw new TypeError(`${name} must be a safe integer.`);
  }

  return parsed;
}

function parseAmount(value, fallback, name) {
  const amount = value === undefined || value === null || value === ''
    ? fallback
    : String(value);

  if (!/^\d+$/.test(amount)) {
    throw new TypeError(`${name} must be a non-negative integer string.`);
  }

  return amount;
}

function loadConfig(env = process.env) {
  const config = {
    network: env.BXS_NETWORK || DEFAULTS.network,
    currency: env.BXS_TREASURY_CURRENCY || DEFAULTS.currency,

    limits: {
      maxVaultBalance: parseAmount(
        env.BXS_TREASURY_MAX_VAULT_BALANCE,
        DEFAULTS.limits.maxVaultBalance,
        'maxVaultBalance'
      ),

      maxTransactionAmount: parseAmount(
        env.BXS_TREASURY_MAX_TRANSACTION,
        DEFAULTS.limits.maxTransactionAmount,
        'maxTransactionAmount'
      ),

      minTransactionAmount: parseAmount(
        env.BXS_TREASURY_MIN_TRANSACTION,
        DEFAULTS.limits.minTransactionAmount,
        'minTransactionAmount'
      ),

      maxDailyWithdrawal: parseAmount(
        env.BXS_TREASURY_MAX_DAILY_WITHDRAWAL,
        DEFAULTS.limits.maxDailyWithdrawal,
        'maxDailyWithdrawal'
      ),

      maxPendingWithdrawals: parseInteger(
        env.BXS_TREASURY_MAX_PENDING_WITHDRAWALS,
        DEFAULTS.limits.maxPendingWithdrawals,
        'maxPendingWithdrawals'
      )
    },

    reserve: {
      minimumRatioBps: parseInteger(
        env.BXS_TREASURY_MIN_RESERVE_BPS,
        DEFAULTS.reserve.minimumRatioBps,
        'minimumRatioBps'
      ),

      targetRatioBps: parseInteger(
        env.BXS_TREASURY_TARGET_RESERVE_BPS,
        DEFAULTS.reserve.targetRatioBps,
        'targetRatioBps'
      ),

      maximumRatioBps: parseInteger(
        env.BXS_TREASURY_MAX_RESERVE_BPS,
        DEFAULTS.reserve.maximumRatioBps,
        'maximumRatioBps'
      )
    },

    multisig: {
      enabled: parseBoolean(
        env.BXS_TREASURY_MULTISIG_ENABLED,
        DEFAULTS.multisig.enabled
      ),

      threshold: parseInteger(
        env.BXS_TREASURY_MULTISIG_THRESHOLD,
        DEFAULTS.multisig.threshold,
        'multisig.threshold'
      ),

      signers: DEFAULTS.multisig.signers,

      requireApprovalForAllWithdrawals: parseBoolean(
        env.BXS_TREASURY_REQUIRE_MULTISIG,
        DEFAULTS.multisig.requireApprovalForAllWithdrawals
      )
    },

    withdrawals: {
      enabled: parseBoolean(
        env.BXS_TREASURY_WITHDRAWALS_ENABLED,
        DEFAULTS.withdrawals.enabled
      ),

      minimumApprovals: parseInteger(
        env.BXS_TREASURY_MIN_APPROVALS,
        DEFAULTS.withdrawals.minimumApprovals,
        'minimumApprovals'
      ),

      expirationMs: parseInteger(
        env.BXS_TREASURY_WITHDRAWAL_EXPIRATION_MS,
        DEFAULTS.withdrawals.expirationMs,
        'expirationMs'
      ),

      requireDestination: parseBoolean(
        env.BXS_TREASURY_REQUIRE_DESTINATION,
        DEFAULTS.withdrawals.requireDestination
      )
    },

    security: {
      emergencyLockEnabled: parseBoolean(
        env.BXS_TREASURY_EMERGENCY_LOCK,
        DEFAULTS.security.emergencyLockEnabled
      ),

      freezeOnAuditFailure: parseBoolean(
        env.BXS_TREASURY_FREEZE_ON_AUDIT_FAILURE,
        DEFAULTS.security.freezeOnAuditFailure
      ),

      rejectNegativeAmounts: DEFAULTS.security.rejectNegativeAmounts,
      rejectDuplicateOperations: DEFAULTS.security.rejectDuplicateOperations
    },

    storage: {
      mode: env.BXS_TREASURY_STORAGE_MODE || DEFAULTS.storage.mode,
      durable: parseBoolean(
        env.BXS_TREASURY_STORAGE_DURABLE,
        DEFAULTS.storage.durable
      )
    },

    audit: {
      enabled: parseBoolean(
        env.BXS_TREASURY_AUDIT_ENABLED,
        DEFAULTS.audit.enabled
      ),

      required: parseBoolean(
        env.BXS_TREASURY_AUDIT_REQUIRED,
        DEFAULTS.audit.required
      )
    }
  };

  validateConfig(config);

  return deepFreeze(config);
}

function validateConfig(config) {
  if (!config.network || !config.currency) {
    throw new Error('Treasury network and currency are required.');
  }

  if (
    BigInt(config.limits.minTransactionAmount) >
    BigInt(config.limits.maxTransactionAmount)
  ) {
    throw new Error('Minimum transaction amount exceeds maximum.');
  }

  if (config.limits.maxPendingWithdrawals < 1) {
    throw new Error('maxPendingWithdrawals must be at least 1.');
  }

  const reserve = config.reserve;

  if (
    reserve.minimumRatioBps < 0 ||
    reserve.targetRatioBps < reserve.minimumRatioBps ||
    reserve.maximumRatioBps < reserve.targetRatioBps ||
    reserve.maximumRatioBps > 10000
  ) {
    throw new Error('Invalid treasury reserve ratios.');
  }

  if (config.multisig.enabled) {
    if (
      config.multisig.threshold < 1 ||
      config.multisig.signers.length > 0 &&
      config.multisig.threshold > config.multisig.signers.length
    ) {
      throw new Error('Invalid multisig threshold or signer configuration.');
    }
  }

  if (
    config.withdrawals.minimumApprovals < 1 ||
    config.withdrawals.expirationMs < 1
  ) {
    throw new Error('Invalid withdrawal approval configuration.');
  }

  if (config.audit.required && !config.audit.enabled) {
    throw new Error('Required audit logging cannot be disabled.');
  }

  if (config.storage.durable && config.storage.mode === 'memory') {
    throw new Error('Memory storage cannot be marked as durable.');
  }
}

function deepFreeze(object) {
  Object.freeze(object);

  for (const value of Object.values(object)) {
    if (
      value &&
      typeof value === 'object' &&
      !Object.isFrozen(value)
    ) {
      deepFreeze(value);
    }
  }

  return object;
}

const config = loadConfig();

module.exports = {
  VERSION: '3.0.0',
  DEFAULTS,
  config,
  loadConfig,
  validateConfig
};
