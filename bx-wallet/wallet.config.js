'use strict';

const config = {
  VERSION: '3.0.0',
  ENABLED: true,
  AUTO_START: false,
  NETWORK: 'mainnet',
  WALLET: {
    NAME: 'BXS Wallet',
    SYMBOL: 'BX',
    DECIMALS: 12,
    ADDRESS_PREFIX: 'BXS',
    DEFAULT_ACCOUNT_NAME: 'Account 1',
    AUTO_LOCK: true,
    AUTO_LOCK_TIMEOUT: 300000,
    AUTO_SAVE: true,
    AUTO_BACKUP: false
  },
  HD: {
    ENABLED: true,
    PURPOSE: 44,
    COIN_TYPE: 7331,
    ACCOUNT: 0,
    CHANGE: 0,
    START_INDEX: 0,
    GAP_LIMIT: 20,
    DEFAULT_PATH: "m/44'/7331'/0'/0/0"
  },
  MNEMONIC: {
    ENABLED: true,
    WORDS: 24,
    LANGUAGE: 'english',
    ENTROPY_BITS: 256,
    PASSPHRASE: false
  },
  KEYSTORE: {
    ENABLED: true,
    FORMAT: 'json',
    CIPHER: 'aes-256-gcm',
    KDF: 'pbkdf2',
    ITERATIONS: 600000,
    KEY_LENGTH: 32,
    SALT_LENGTH: 32,
    IV_LENGTH: 12
  },
  SECURITY: {
    REQUIRE_PASSWORD: true,
    MIN_PASSWORD_LENGTH: 12,
    LOCK_AFTER_FAILURES: 5,
    LOCK_DURATION: 900000
  },
  NETWORK_CONFIG: {
    rpcUrl: '',
    requestTimeoutMs: 15000
  }
};

module.exports = Object.freeze(config);
