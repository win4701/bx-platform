
'use strict';

const { WalletError } = require('../utils/errors');

const TRANSACTION_TYPES = Object.freeze([
  'transfer',
  'contract_call',
]);

const DEFAULTS = Object.freeze({
  maxDataSize: 1024 * 1024,
  maxMemoLength: 500,
  maxAddressLength: 256,
  maxNetworkLength: 64,
  maxChainIdLength: 128,
  maxNonce: Number.MAX_SAFE_INTEGER,
});

class TransactionValidator {
  constructor({
    network,
    chainId,
    addressProvider,
    config = {},
  } = {}) {
    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    this.network = network;
    this.chainId = chainId;
    this.addressProvider = addressProvider;

    for (const [key, min] of [
      ['maxDataSize', 1],
      ['maxMemoLength', 0],
      ['maxAddressLength', 1],
      ['maxNetworkLength', 1],
      ['maxChainIdLength', 1],
      ['maxNonce', 0],
    ]) {
      if (!Number.isSafeInteger(this.config[key]) || this.config[key] < min) {
        throw new WalletError('INVALID_CONFIG', `${key} has an invalid value.`);
      }
    }
  }

  /**
   * Validate a transaction.
   *
   * Returns true when valid.
   * Throws WalletError when invalid.
   */
  async validate(transaction) {
    this._validateObject(transaction);

    this._rejectUnknownFields(transaction, [
      'version',
      'network',
      'chainId',
      'type',
      'from',
      'to',
      'nonce',
      'fee',
      'memo',
      'createdAt',
      'asset',
      'amount',
      'value',
      'data',
    ]);

    this._validateVersion(transaction.version);
    this._validateNetwork(transaction.network);
    this._validateChainId(transaction.chainId);
    this._validateType(transaction.type);

    await this._validateAddress(transaction.from, 'from');
    await this._validateAddress(transaction.to, 'to');

    if (
      transaction.from.trim().toLowerCase() ===
      transaction.to.trim().toLowerCase()
    ) {
      throw new WalletError(
        'INVALID_RECIPIENT',
        'Sender and recipient must be different.'
      );
    }

    this._validateNonce(transaction.nonce);
    this._validateAmount(transaction.fee, 'fee', true);
    this._validateMemo(transaction.memo);
    this._validateDate(transaction.createdAt);

    if (transaction.type === 'transfer') {
      await this._validateTransfer(transaction);
    }

    if (transaction.type === 'contract_call') {
      this._validateContractCall(transaction);
    }

    return true;
  }

  async validateOrThrow(transaction) {
    return this.validate(transaction);
  }

  async isValid(transaction) {
    try {
      await this.validate(transaction);
      return true;
    } catch {
      return false;
    }
  }

  async _validateTransfer(transaction) {
    this._rejectUnknownFields(transaction, [
      'version',
      'network',
      'chainId',
      'type',
      'from',
      'to',
      'nonce',
      'fee',
      'memo',
      'createdAt',
      'asset',
      'amount',
    ]);

    this._validateAmount(transaction.amount, 'amount', false);

    if (
      typeof transaction.asset !== 'string' ||
      !transaction.asset.trim() ||
      transaction.asset.length > 64
    ) {
      throw new WalletError(
        'INVALID_ASSET',
        'Transfer asset must be a valid string.'
      );
    }
  }

  _validateContractCall(transaction) {
    this._rejectUnknownFields(transaction, [
      'version',
      'network',
      'chainId',
      'type',
      'from',
      'to',
      'nonce',
      'fee',
      'memo',
      'createdAt',
      'value',
      'data',
    ]);

    this._validateAmount(transaction.value, 'value', true);

    if (
      typeof transaction.data !== 'string' ||
      transaction.data.length % 2 !== 0 ||
      !/^[0-9a-fA-F]*$/.test(transaction.data)
    ) {
      throw new WalletError(
        'INVALID_CONTRACT_DATA',
        'Contract data must be a valid hexadecimal string.'
      );
    }

    const dataSize = transaction.data.length / 2;

    if (dataSize > this.config.maxDataSize) {
      throw new WalletError(
        'CONTRACT_DATA_TOO_LARGE',
        'Contract data exceeds the configured size limit.'
      );
    }
  }

  _validateObject(value) {
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value)
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION',
        'Transaction must be an object.'
      );
    }
  }

  _validateVersion(version) {
    if (version !== 1) {
      throw new WalletError(
        'UNSUPPORTED_TRANSACTION_VERSION',
        'Unsupported transaction version.'
      );
    }
  }

  _validateNetwork(network) {
    this._validateRequiredString(
      network,
      'network',
      this.config.maxNetworkLength
    );

    if (
      this.network !== undefined &&
      network !== this.network
    ) {
      throw new WalletError(
        'NETWORK_MISMATCH',
        'Transaction network does not match the configured network.'
      );
    }
  }

  _validateChainId(chainId) {
    this._validateRequiredString(
      chainId,
      'chainId',
      this.config.maxChainIdLength
    );

    if (
      this.chainId !== undefined &&
      String(chainId) !== String(this.chainId)
    ) {
      throw new WalletError(
        'CHAIN_ID_MISMATCH',
        'Transaction chain ID does not match the configured chain.'
      );
    }
  }

  _validateType(type) {
    if (!TRANSACTION_TYPES.includes(type)) {
      throw new WalletError(
        'UNSUPPORTED_TRANSACTION_TYPE',
        'Unsupported transaction type.'
      );
    }
  }

  async _validateAddress(address, fieldName) {
    this._validateRequiredString(
      address,
      fieldName,
      this.config.maxAddressLength
    );

    if (this.addressProvider) {
      if (
        typeof this.addressProvider.validateAddress !== 'function'
      ) {
        throw new WalletError(
          'INVALID_ADDRESS_PROVIDER',
          'Address provider must implement validateAddress().'
        );
      }

      const result = await this.addressProvider.validateAddress(
        address
      );

      if (result !== true) {
        throw new WalletError(
          'INVALID_ADDRESS',
          `${fieldName} address is invalid.`
        );
      }
    }
  }

  _validateNonce(nonce) {
    if (
      !Number.isSafeInteger(nonce) ||
      nonce < 0 ||
      nonce > this.config.maxNonce
    ) {
      throw new WalletError(
        'INVALID_NONCE',
        'Nonce must be a non-negative safe integer.'
      );
    }
  }

  _validateAmount(value, fieldName, allowZero) {
    if (
      typeof value !== 'string' ||
      !/^(0|[1-9]\d*)$/.test(value)
    ) {
      throw new WalletError(
        'INVALID_AMOUNT',
        `${fieldName} must be an unsigned integer string in base units.`
      );
    }

    if (!allowZero && value === '0') {
      throw new WalletError(
        'INVALID_AMOUNT',
        `${fieldName} must be greater than zero.`
      );
    }

    if (value.length > 100) {
      throw new WalletError(
        'AMOUNT_TOO_LARGE',
        `${fieldName} exceeds the supported digit length.`
      );
    }
  }

  _validateMemo(memo) {
    if (memo === undefined) {
      return;
    }

    if (
      typeof memo !== 'string' ||
      Buffer.byteLength(memo, 'utf8') > this.config.maxMemoLength
    ) {
      throw new WalletError(
        'INVALID_MEMO',
        'Memo is invalid or too long.'
      );
    }
  }

  _validateDate(createdAt) {
    if (
      typeof createdAt !== 'string' ||
      !Number.isFinite(Date.parse(createdAt))
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_DATE',
        'createdAt must be a valid date string.'
      );
    }
  }

  _validateRequiredString(value, fieldName, maxLength) {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > maxLength
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION_FIELD',
        `${fieldName} is invalid.`
      );
    }
  }

  _rejectUnknownFields(object, allowedFields) {
    const allowed = new Set(allowedFields);

    for (const field of Object.keys(object)) {
      if (!allowed.has(field)) {
        throw new WalletError(
          'UNKNOWN_TRANSACTION_FIELD',
          `Unsupported transaction field: ${field}`
        );
      }
    }
  }
}

module.exports = {
  TransactionValidator,
  TRANSACTION_TYPES,
  DEFAULTS,
};
