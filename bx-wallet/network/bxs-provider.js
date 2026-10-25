
'use strict';

const { WalletError } = require('../utils/errors');

const DEFAULT_METHODS = Object.freeze({
  getNetworkInfo: 'bxs_getNetworkInfo',
  getBalance: 'bxs_getBalance',
  getNonce: 'bxs_getNonce',
  getTransaction: 'bxs_getTransaction',
  getTransactionReceipt: 'bxs_getTransactionReceipt',
  sendRawTransaction: 'bxs_sendRawTransaction',
  getBlockHeight: 'bxs_getBlockHeight',
  estimateFee: 'bxs_estimateFee',
});

const DEFAULTS = Object.freeze({
  requestTimeout: 15000,
  maxResponseSize: 2 * 1024 * 1024,
  maxRawTransactionSize: 1024 * 1024,
});

class BXSProvider {
  constructor({
    rpcClient,
    network,
    chainId,
    addressProvider,
    methods = {},
    config = {},
  } = {}) {
    if (!rpcClient || typeof rpcClient.request !== 'function') {
      throw new WalletError(
        'INVALID_RPC_CLIENT',
        'rpcClient must implement request(method, params).'
      );
    }

    if (typeof network !== 'string' || !network.trim()) {
      throw new WalletError(
        'INVALID_NETWORK',
        'A network name is required.'
      );
    }

    if (
      chainId === undefined ||
      chainId === null ||
      String(chainId).trim() === ''
    ) {
      throw new WalletError(
        'INVALID_CHAIN_ID',
        'A chain ID is required.'
      );
    }

    this.rpcClient = rpcClient;
    this.network = network;
    this.chainId = String(chainId);
    this.addressProvider = addressProvider;

    this.methods = Object.freeze({
      ...DEFAULT_METHODS,
      ...methods,
    });

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    this._validateConfig();
  }

  /**
   * Get information about the connected BXS network.
   */
  async getNetworkInfo() {
    const result = await this._request(
      'getNetworkInfo',
      []
    );

    if (!result || typeof result !== 'object') {
      throw new WalletError(
        'INVALID_NETWORK_RESPONSE',
        'The RPC returned invalid network information.'
      );
    }

    return Object.freeze({
      ...result,
      configuredNetwork: this.network,
      configuredChainId: this.chainId,
    });
  }

  /**
   * Check whether the RPC endpoint is reachable.
   */
  async isConnected() {
    try {
      await this.getNetworkInfo();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Validate an address using the injected BXS address provider.
   */
  async validateAddress(address) {
    this._requireAddress(address);

    if (
      !this.addressProvider ||
      typeof this.addressProvider.validateAddress !== 'function'
    ) {
      throw new WalletError(
        'ADDRESS_VALIDATION_UNAVAILABLE',
        'A BXS address validation provider is required.'
      );
    }

    const result = await this.addressProvider.validateAddress(address);

    return result === true;
  }

  /**
   * Get an account balance.
   *
   * The returned amount must be an integer string in base units.
   */
  async getBalance(address, asset = 'BXS') {
    await this._assertAddress(address);

    this._requireString(asset, 'asset', 64);

    const result = await this._request(
      'getBalance',
      [address, asset]
    );

    return this._normalizeAmount(result, 'balance');
  }

  /**
   * Get the next transaction nonce for an account.
   */
  async getNonce(address) {
    await this._assertAddress(address);

    const result = await this._request(
      'getNonce',
      [address]
    );

    if (
      !Number.isSafeInteger(result) ||
      result < 0
    ) {
      throw new WalletError(
        'INVALID_NONCE_RESPONSE',
        'The RPC returned an invalid nonce.'
      );
    }

    return result;
  }

  /**
   * Estimate transaction fees.
   *
   * The transaction format must match the official BXS RPC specification.
   */
  async estimateFee(transaction) {
    this._requireObject(transaction, 'transaction');

    const result = await this._request(
      'estimateFee',
      [transaction]
    );

    return this._normalizeAmount(result, 'fee');
  }

  /**
   * Broadcast a signed raw transaction.
   *
   * rawTransaction must be a hexadecimal string.
   */
  async sendRawTransaction(rawTransaction) {
    this._validateRawTransaction(rawTransaction);

    const result = await this._request(
      'sendRawTransaction',
      [rawTransaction]
    );

    if (
      typeof result !== 'string' ||
      !/^[0-9a-fA-F]+$/.test(result)
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_HASH',
        'The RPC returned an invalid transaction hash.'
      );
    }

    return result.toLowerCase();
  }

  /**
   * Retrieve a transaction by its hash.
   */
  async getTransaction(hash) {
    this._validateHash(hash);

    return this._request(
      'getTransaction',
      [hash]
    );
  }

  /**
   * Retrieve the receipt of a transaction.
   */
  async getTransactionReceipt(hash) {
    this._validateHash(hash);

    return this._request(
      'getTransactionReceipt',
      [hash]
    );
  }

  /**
   * Get the current block height.
   */
  async getBlockHeight() {
    const result = await this._request(
      'getBlockHeight',
      []
    );

    if (
      !Number.isSafeInteger(result) ||
      result < 0
    ) {
      throw new WalletError(
        'INVALID_BLOCK_HEIGHT',
        'The RPC returned an invalid block height.'
      );
    }

    return result;
  }

  /**
   * Check whether the configured chain matches the connected network.
   */
  async verifyNetwork() {
    const info = await this.getNetworkInfo();

    if (
      info.chainId === undefined ||
      String(info.chainId) !== this.chainId
    ) {
      throw new WalletError(
        'CHAIN_ID_MISMATCH',
        'Connected RPC chain ID does not match wallet configuration.'
      );
    }

    if (
      info.network !== undefined &&
      info.network !== this.network
    ) {
      throw new WalletError(
        'NETWORK_MISMATCH',
        'Connected RPC network does not match wallet configuration.'
      );
    }

    return true;
  }

  /**
   * Internal RPC request wrapper.
   */
  async _request(methodKey, params) {
    const method = this.methods[methodKey];

    if (typeof method !== 'string' || !method.trim()) {
      throw new WalletError(
        'INVALID_RPC_METHOD',
        `RPC method "${methodKey}" is not configured.`
      );
    }

    try {
      const result = await this.rpcClient.request(
        method,
        params
      );

      this._validateResponseSize(result);

      return result;
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'RPC_REQUEST_FAILED',
        `RPC request failed: ${method}`,
        { cause: error }
      );
    }
  }

  async _assertAddress(address) {
    const valid = await this.validateAddress(address);

    if (!valid) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'The supplied BXS address is invalid.'
      );
    }
  }

  _requireAddress(address) {
    this._requireString(
      address,
      'address',
      256
    );
  }

  _requireString(value, fieldName, maxLength) {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > maxLength
    ) {
      throw new WalletError(
        'INVALID_ARGUMENT',
        `${fieldName} is invalid.`
      );
    }
  }

  _requireObject(value, fieldName) {
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value)
    ) {
      throw new WalletError(
        'INVALID_ARGUMENT',
        `${fieldName} must be an object.`
      );
    }
  }

  _normalizeAmount(value, fieldName) {
    let amount = value;

    // Allow RPC responses that wrap the amount.
    if (
      amount &&
      typeof amount === 'object' &&
      !Array.isArray(amount) &&
      typeof amount.amount === 'string'
    ) {
      amount = amount.amount;
    }

    if (
      typeof amount !== 'string' ||
      !/^(0|[1-9]\d*)$/.test(amount)
    ) {
      throw new WalletError(
        'INVALID_RPC_AMOUNT',
        `RPC returned an invalid ${fieldName}.`
      );
    }

    return amount;
  }

  _validateRawTransaction(rawTransaction) {
    if (
      typeof rawTransaction !== 'string' ||
      rawTransaction.length === 0 ||
      rawTransaction.length % 2 !== 0 ||
      !/^[0-9a-fA-F]+$/.test(rawTransaction)
    ) {
      throw new WalletError(
        'INVALID_RAW_TRANSACTION',
        'Raw transaction must be valid hexadecimal.'
      );
    }

    const byteLength = rawTransaction.length / 2;

    if (byteLength > this.config.maxRawTransactionSize) {
      throw new WalletError(
        'TRANSACTION_TOO_LARGE',
        'Raw transaction exceeds the configured size limit.'
      );
    }
  }

  _validateHash(hash) {
    if (
      typeof hash !== 'string' ||
      hash.length === 0 ||
      hash.length % 2 !== 0 ||
      !/^[0-9a-fA-F]+$/.test(hash)
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_HASH',
        'Transaction hash must be valid hexadecimal.'
      );
    }
  }

  _validateResponseSize(result) {
    let size;

    try {
      size = Buffer.byteLength(JSON.stringify(result), 'utf8');
    } catch {
      throw new WalletError(
        'INVALID_RPC_RESPONSE',
        'RPC response cannot be serialized.'
      );
    }

    if (size > this.config.maxResponseSize) {
      throw new WalletError(
        'RPC_RESPONSE_TOO_LARGE',
        'RPC response exceeds the configured size limit.'
      );
    }
  }

  _validateConfig() {
    for (const key of [
      'requestTimeout',
      'maxResponseSize',
      'maxRawTransactionSize',
    ]) {
      if (
        !Number.isSafeInteger(this.config[key]) ||
        this.config[key] <= 0
      ) {
        throw new WalletError(
          'INVALID_CONFIG',
          `${key} must be a positive safe integer.`
        );
      }
    }
  }
}

module.exports = {
  BXSProvider,
  DEFAULT_METHODS,
  DEFAULTS,
};
