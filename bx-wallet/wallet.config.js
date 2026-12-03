
'use strict';

const { WalletError } = require('./utils/errors');

const DEFAULTS = Object.freeze({
  appName: 'BX Wallet',
  appVersion: '4.2.0',
  network: 'bxs',
  environment: 'development',

  security: {
    minPasswordLength: 12,
    maxPasswordBytes: 1024,
    kdfIterations: 600_000,
    sessionTimeoutMs: 15 * 60 * 1000,
    maxFailedUnlockAttempts: 5,
    unlockCooldownMs: 60 * 1000,
  },

  wallet: {
    maxAccounts: 100,
    maxAddressLength: 256,
    defaultMnemonicStrength: 256,
  },

  transaction: {
    maxPayloadBytes: 1024 * 1024,
    maxAmountDigits: 78,
    requireSimulation: true,
  },

  rpc: {
    timeoutMs: 15_000,
    maxRetries: 2,
    maxResponseBytes: 2 * 1024 * 1024,
  },
});

const ALLOWED_ENVIRONMENTS = new Set([
  'development',
  'test',
  'production',
]);

function readInteger(name, fallback, { min, max } = {}) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  if (!/^\d+$/.test(raw)) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      `${name} must be a positive integer.`,
      { status: 500, expose: false }
    );
  }

  const value = Number(raw);

  if (
    !Number.isSafeInteger(value) ||
    (min !== undefined && value < min) ||
    (max !== undefined && value > max)
  ) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      `${name} is outside the allowed range.`,
      { status: 500, expose: false }
    );
  }

  return value;
}

function readBoolean(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  if (raw === 'true') return true;
  if (raw === 'false') return false;

  throw new WalletError(
    'INVALID_CONFIGURATION',
    `${name} must be "true" or "false".`,
    { status: 500, expose: false }
  );
}

function readString(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  return raw.trim();
}

function validateRpcUrl(value, environment) {
  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'BXS_RPC_URL must be a valid URL.',
      { status: 500, expose: false }
    );
  }

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'BXS_RPC_URL must use HTTP or HTTPS.',
      { status: 500, expose: false }
    );
  }

  if (environment === 'production' && parsed.protocol !== 'https:') {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'Production RPC endpoints must use HTTPS.',
      { status: 500, expose: false }
    );
  }

  if (parsed.username || parsed.password) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'Do not place credentials inside the RPC URL.',
      { status: 500, expose: false }
    );
  }

  return parsed.toString();
}

function buildConfig() {
  const environment = readString(
    'NODE_ENV',
    DEFAULTS.environment
  );

  if (!ALLOWED_ENVIRONMENTS.has(environment)) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'NODE_ENV must be development, test, or production.',
      { status: 500, expose: false }
    );
  }

  const rpcUrl = readString('BXS_RPC_URL', '');

  if (environment === 'production' && !rpcUrl) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'BXS_RPC_URL must be configured in production.',
      { status: 500, expose: false }
    );
  }

  const rpc = {
    url: rpcUrl ? validateRpcUrl(rpcUrl, environment) : null,
    timeoutMs: readInteger(
      'BXS_RPC_TIMEOUT_MS',
      DEFAULTS.rpc.timeoutMs,
      { min: 1000, max: 120_000 }
    ),
    maxRetries: readInteger(
      'BXS_RPC_MAX_RETRIES',
      DEFAULTS.rpc.maxRetries,
      { min: 0, max: 5 }
    ),
    maxResponseBytes: readInteger(
      'BXS_RPC_MAX_RESPONSE_BYTES',
      DEFAULTS.rpc.maxResponseBytes,
      { min: 1024, max: 10 * 1024 * 1024 }
    ),
  };

  const config = {
    appName: DEFAULTS.appName,
    appVersion: DEFAULTS.appVersion,
    environment,
    network: readString('BXS_NETWORK', DEFAULTS.network),

    security: {
      minPasswordLength: readInteger(
        'WALLET_MIN_PASSWORD_LENGTH',
        DEFAULTS.security.minPasswordLength,
        { min: 8, max: 256 }
      ),
      maxPasswordBytes: DEFAULTS.security.maxPasswordBytes,
      kdfIterations: readInteger(
        'WALLET_KDF_ITERATIONS',
        DEFAULTS.security.kdfIterations,
        { min: 600_000, max: 2_000_000 }
      ),
      sessionTimeoutMs: readInteger(
        'WALLET_SESSION_TIMEOUT_MS',
        DEFAULTS.security.sessionTimeoutMs,
        { min: 60_000, max: 24 * 60 * 60 * 1000 }
      ),
      maxFailedUnlockAttempts: readInteger(
        'WALLET_MAX_FAILED_UNLOCKS',
        DEFAULTS.security.maxFailedUnlockAttempts,
        { min: 1, max: 20 }
      ),
      unlockCooldownMs: readInteger(
        'WALLET_UNLOCK_COOLDOWN_MS',
        DEFAULTS.security.unlockCooldownMs,
        { min: 1000, max: 60 * 60 * 1000 }
      ),
    },

    wallet: {
      maxAccounts: readInteger(
        'WALLET_MAX_ACCOUNTS',
        DEFAULTS.wallet.maxAccounts,
        { min: 1, max: 1000 }
      ),
      maxAddressLength: DEFAULTS.wallet.maxAddressLength,
      defaultMnemonicStrength: DEFAULTS.wallet.defaultMnemonicStrength,
    },

    transaction: {
      maxPayloadBytes: readInteger(
        'WALLET_MAX_TX_BYTES',
        DEFAULTS.transaction.maxPayloadBytes,
        { min: 1024, max: 10 * 1024 * 1024 }
      ),
      maxAmountDigits: DEFAULTS.transaction.maxAmountDigits,
      requireSimulation: readBoolean(
        'WALLET_REQUIRE_SIMULATION',
        DEFAULTS.transaction.requireSimulation
      ),
    },

    rpc,
  };

  if (config.network.length > 64) {
    throw new WalletError(
      'INVALID_CONFIGURATION',
      'BXS_NETWORK is too long.',
      { status: 500, expose: false }
    );
  }

  return deepFreeze(config);
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);

    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
  }

  return value;
}

const config = buildConfig();

module.exports = config;
