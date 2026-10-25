
'use strict';

const { WalletError } = require('../utils/errors');

const NETWORK_NAMES = Object.freeze({
  MAINNET: 'mainnet',
  TESTNET: 'testnet',
  LOCAL: 'local',
});

const DEFAULT_NETWORK = 'testnet';

const NETWORKS = Object.freeze({
  mainnet: Object.freeze({
    name: 'mainnet',
    displayName: 'BXS Mainnet',
    chainId: 'bxs-mainnet',
    rpcUrl: 'https://mainnet-rpc.example.com',
    explorerUrl: 'https://explorer.example.com',
    nativeAsset: 'BXS',
    decimals: 18,
    isTestnet: false,
    isProduction: true,
  }),

  testnet: Object.freeze({
    name: 'testnet',
    displayName: 'BXS Testnet',
    chainId: 'bxs-testnet',
    rpcUrl: 'https://testnet-rpc.example.com',
    explorerUrl: 'https://testnet-explorer.example.com',
    nativeAsset: 'BXS',
    decimals: 18,
    isTestnet: true,
    isProduction: false,
  }),

  local: Object.freeze({
    name: 'local',
    displayName: 'BXS Local Development',
    chainId: 'bxs-local',
    rpcUrl: 'http://127.0.0.1:8545',
    explorerUrl: null,
    nativeAsset: 'BXS',
    decimals: 18,
    isTestnet: true,
    isProduction: false,
  }),
});

const DEFAULT_RPC_CONFIG = Object.freeze({
  timeout: 15000,
  maxRetries: 0,
  retryDelay: 500,
  maxResponseSize: 2 * 1024 * 1024,
  maxRequestSize: 1024 * 1024,
});

class NetworkConfig {
  constructor({
    network = process.env.BXS_NETWORK || DEFAULT_NETWORK,
    rpcUrl = process.env.BXS_RPC_URL,
    chainId = process.env.BXS_CHAIN_ID,
    explorerUrl = process.env.BXS_EXPLORER_URL,
    environment = process.env.NODE_ENV || 'development',
    rpc = {},
  } = {}) {
    this.environment = environment;

    if (!['development', 'test', 'production'].includes(environment)) {
      throw new WalletError(
        'INVALID_ENVIRONMENT',
        'Unsupported application environment.'
      );
    }

    const selected = NETWORKS[network];

    if (!selected) {
      throw new WalletError(
        'UNSUPPORTED_NETWORK',
        `Unsupported network: ${network}`
      );
    }

    const resolvedRpcUrl = rpcUrl || selected.rpcUrl;
    const resolvedChainId = chainId || selected.chainId;

    this._validateUrl(resolvedRpcUrl, 'RPC URL');
    this._validateChainId(resolvedChainId);

    if (environment === 'production') {
      this._requireHttps(resolvedRpcUrl, 'RPC URL');
    }

    const resolvedExplorerUrl =
      explorerUrl !== undefined
        ? explorerUrl
        : selected.explorerUrl;

    if (resolvedExplorerUrl !== null) {
      this._validateUrl(resolvedExplorerUrl, 'Explorer URL');

      if (environment === 'production') {
        this._requireHttps(resolvedExplorerUrl, 'Explorer URL');
      }
    }

    this.network = Object.freeze({
      ...selected,
      rpcUrl: resolvedRpcUrl,
      chainId: String(resolvedChainId),
      explorerUrl: resolvedExplorerUrl,
    });

    this.rpc = Object.freeze({
      ...DEFAULT_RPC_CONFIG,
      ...rpc,
    });

    this._validateRpcConfig();

    Object.freeze(this);
  }

  /**
   * Return the selected network configuration.
   */
  getNetwork() {
    return this.network;
  }

  /**
   * Return the RPC configuration.
   */
  getRpcConfig() {
    return this.rpc;
  }

  /**
   * Return the selected network name.
   */
  getNetworkName() {
    return this.network.name;
  }

  /**
   * Return the configured chain ID.
   */
  getChainId() {
    return this.network.chainId;
  }

  /**
   * Return the RPC endpoint.
   */
  getRpcUrl() {
    return this.network.rpcUrl;
  }

  /**
   * Return the block explorer URL.
   */
  getExplorerUrl() {
    return this.network.explorerUrl;
  }

  /**
   * Return native asset information.
   */
  getNativeAsset() {
    return Object.freeze({
      symbol: this.network.nativeAsset,
      decimals: this.network.decimals,
    });
  }

  /**
   * Check whether the selected network is a test network.
   */
  isTestnet() {
    return this.network.isTestnet;
  }

  /**
   * Check whether the application is running in production.
   */
  isProduction() {
    return this.environment === 'production';
  }

  /**
   * Check whether the selected network is the mainnet.
   */
  isMainnet() {
    return this.network.name === NETWORK_NAMES.MAINNET;
  }

  /**
   * Ensure that the application is allowed to use mainnet.
   */
  assertMainnetAllowed() {
    if (!this.isMainnet()) {
      throw new WalletError(
        'MAINNET_REQUIRED',
        'This operation requires the BXS mainnet.'
      );
    }

    if (this.environment !== 'production') {
      throw new WalletError(
        'MAINNET_ENVIRONMENT_RESTRICTED',
        'Mainnet operations are disabled outside production.'
      );
    }

    if (
      this.network.rpcUrl.includes('.example.com')
    ) {
      throw new WalletError(
        'UNCONFIGURED_MAINNET',
        'Configure the official BXS mainnet RPC endpoint first.'
      );
    }

    return true;
  }

  /**
   * Ensure that a requested network matches the configured network.
   */
  assertNetwork(expectedNetwork) {
    if (expectedNetwork !== this.network.name) {
      throw new WalletError(
        'NETWORK_MISMATCH',
        'Requested network does not match wallet configuration.'
      );
    }

    return true;
  }

  /**
   * Build a transaction explorer URL.
   */
  getTransactionUrl(hash) {
    if (!this.network.explorerUrl) {
      return null;
    }

    this._validateHash(hash);

    return `${this.network.explorerUrl.replace(/\/+$/, '')}/tx/${encodeURIComponent(hash)}`;
  }

  /**
   * Build an address explorer URL.
   */
  getAddressUrl(address) {
    if (!this.network.explorerUrl) {
      return null;
    }

    if (
      typeof address !== 'string' ||
      !address.trim() ||
      address.length > 256
    ) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'A valid address is required.'
      );
    }

    return `${this.network.explorerUrl.replace(/\/+$/, '')}/address/${encodeURIComponent(address)}`;
  }

  _validateUrl(value, fieldName) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new WalletError(
        'INVALID_NETWORK_URL',
        `${fieldName} is required.`
      );
    }

    let parsed;

    try {
      parsed = new URL(value);
    } catch {
      throw new WalletError(
        'INVALID_NETWORK_URL',
        `${fieldName} is invalid.`
      );
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new WalletError(
        'INVALID_NETWORK_URL',
        `${fieldName} must use HTTP or HTTPS.`
      );
    }

    if (parsed.username || parsed.password) {
      throw new WalletError(
        'INVALID_NETWORK_URL',
        `${fieldName} must not contain embedded credentials.`
      );
    }
  }

  _requireHttps(value, fieldName) {
    if (!value.startsWith('https://')) {
      throw new WalletError(
        'INSECURE_NETWORK_URL',
        `${fieldName} must use HTTPS in production.`
      );
    }
  }

  _validateChainId(chainId) {
    if (
      typeof chainId !== 'string' ||
      !chainId.trim() ||
      chainId.length > 128
    ) {
      throw new WalletError(
        'INVALID_CHAIN_ID',
        'Chain ID must be a non-empty string.'
      );
    }
  }

  _validateHash(hash) {
    if (
      typeof hash !== 'string' ||
      !/^[0-9a-fA-F]+$/.test(hash) ||
      hash.length % 2 !== 0
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_HASH',
        'Transaction hash must be valid hexadecimal.'
      );
    }
  }

  _validateRpcConfig() {
    const positiveFields = [
      'timeout',
      'maxResponseSize',
      'maxRequestSize',
    ];

    for (const field of positiveFields) {
      if (
        !Number.isSafeInteger(this.rpc[field]) ||
        this.rpc[field] <= 0
      ) {
        throw new WalletError(
          'INVALID_RPC_CONFIG',
          `${field} must be a positive safe integer.`
        );
      }
    }

    if (
      !Number.isSafeInteger(this.rpc.maxRetries) ||
      this.rpc.maxRetries < 0 ||
      this.rpc.maxRetries > 5
    ) {
      throw new WalletError(
        'INVALID_RPC_CONFIG',
        'maxRetries must be between 0 and 5.'
      );
    }

    if (
      !Number.isSafeInteger(this.rpc.retryDelay) ||
      this.rpc.retryDelay < 0
    ) {
      throw new WalletError(
        'INVALID_RPC_CONFIG',
        'retryDelay must be a non-negative safe integer.'
      );
    }
  }
}

module.exports = {
  NetworkConfig,
  NETWORKS,
  NETWORK_NAMES,
  DEFAULT_NETWORK,
  DEFAULT_RPC_CONFIG,
};
