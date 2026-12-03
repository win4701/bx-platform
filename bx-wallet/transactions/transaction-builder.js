
'use strict';

const { WalletError } = require('../utils/errors');

const DEFAULTS = Object.freeze({
  MAX_AMOUNT_LENGTH: 80,
  MAX_DATA_SIZE: 1024 * 1024,
  MAX_NONCE: Number.MAX_SAFE_INTEGER
});

const TRANSACTION_TYPES = Object.freeze({
  TRANSFER: 'transfer',
  CONTRACT_CALL: 'contract_call'
});

class TransactionBuilder {
  constructor({
    network,
    chainId,
    nativeAsset = 'BXS',
    maxDataSize = DEFAULTS.MAX_DATA_SIZE
  } = {}) {
    if (typeof network !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(network)) {
      throw new WalletError(
        'INVALID_NETWORK',
        'A valid network name is required.'
      );
    }

    if (
      (typeof chainId !== 'string' || !chainId.trim() || chainId.length > 128) &&
      !Number.isSafeInteger(chainId)
    ) {
      throw new WalletError(
        'INVALID_CHAIN_ID',
        'A valid chain ID is required.'
      );
    }

    if (typeof nativeAsset !== 'string' || !/^[A-Za-z0-9._-]{1,20}$/.test(nativeAsset)) {
      throw new WalletError(
        'INVALID_NATIVE_ASSET',
        'A valid native asset symbol is required.'
      );
    }

    if (
      !Number.isSafeInteger(maxDataSize) ||
      maxDataSize < 0 ||
      maxDataSize > 10 * 1024 * 1024
    ) {
      throw new WalletError(
        'INVALID_DATA_SIZE',
        'Invalid maximum transaction data size.'
      );
    }

    this.network = network;
    this.chainId = chainId;
    this.nativeAsset = nativeAsset;
    this.maxDataSize = maxDataSize;
    Object.freeze(this);
  }

  /**
   * Build a native asset transfer transaction.
   *
   * Amounts and fees are represented as decimal strings.
   * This avoids JavaScript floating-point precision problems.
   */
  buildTransfer({
    from,
    to,
    amount,
    fee,
    nonce,
    memo = '',
    asset = this.nativeAsset
  } = {}) {
    this._validateAddress(from, 'sender');
    this._validateAddress(to, 'recipient');

    if (from.toLowerCase() === to.toLowerCase()) {
      throw new WalletError(
        'INVALID_RECIPIENT',
        'Sender and recipient addresses must be different.'
      );
    }

    this._validateAmount(amount, 'amount');
    this._validateAmount(fee, 'fee');
    this._validateNonce(nonce);
    this._validateAsset(asset);
    this._validateMemo(memo);

    return this._createTransaction({
      type: TRANSACTION_TYPES.TRANSFER,
      from,
      to,
      amount,
      fee,
      nonce,
      asset,
      memo
    });
  }

  /**
   * Build a smart contract call.
   *
   * Contract execution rules and ABI encoding must be
   * implemented according to the official BXS protocol.
   */
  buildContractCall({
    from,
    contractAddress,
    value = '0',
    fee,
    nonce,
    data,
    memo = ''
  } = {}) {
    this._validateAddress(from, 'sender');
    this._validateAddress(contractAddress, 'contract');

    this._validateAmount(value, 'value');
    this._validateAmount(fee, 'fee');
    this._validateNonce(nonce);
    this._validateMemo(memo);

    if (!Buffer.isBuffer(data)) {
      throw new WalletError(
        'INVALID_CONTRACT_DATA',
        'Contract data must be a Buffer.'
      );
    }

    if (data.length > this.maxDataSize) {
      throw new WalletError(
        'CONTRACT_DATA_TOO_LARGE',
        'Contract data exceeds the maximum allowed size.'
      );
    }

    return this._createTransaction({
      type: TRANSACTION_TYPES.CONTRACT_CALL,
      from,
      to: contractAddress,
      value,
      fee,
      nonce,
      data: data.toString('hex'),
      memo
    });
  }

  /**
   * Build a transaction from an explicit type.
   */
  build(transaction) {
    if (
      !transaction ||
      typeof transaction !== 'object' ||
      Array.isArray(transaction)
    ) {
      throw new WalletError(
        'INVALID_TRANSACTION',
        'Transaction must be an object.'
      );
    }

    switch (transaction.type) {
      case TRANSACTION_TYPES.TRANSFER:
        return this.buildTransfer(transaction);

      case TRANSACTION_TYPES.CONTRACT_CALL:
        return this.buildContractCall({
          ...transaction,
          data: this._decodeHexData(transaction.data)
        });

      default:
        throw new WalletError(
          'UNSUPPORTED_TRANSACTION_TYPE',
          'Unsupported transaction type.'
        );
    }
  }

  /**
   * Create the normalized transaction structure.
   */
  _createTransaction(fields) {
    const transaction = {
      version: 1,
      network: this.network,
      chainId: this.chainId,
      type: fields.type,
      from: fields.from,
      to: fields.to,
      nonce: fields.nonce,
      fee: fields.fee,
      memo: fields.memo,
      createdAt: new Date().toISOString()
    };

    if (fields.type === TRANSACTION_TYPES.TRANSFER) {
      transaction.asset = fields.asset;
      transaction.amount = fields.amount;
    }

    if (fields.type === TRANSACTION_TYPES.CONTRACT_CALL) {
      transaction.value = fields.value;
      transaction.data = fields.data;
    }

    return Object.freeze(transaction);
  }

  /**
   * Validate an address.
   *
   * Replace this generic validation with the official BXS
   * address validation implementation before production use.
   */
  _validateAddress(address, fieldName) {
    if (
      typeof address !== 'string' ||
      address.trim().length === 0 ||
      address.length > 256
    ) {
      throw new WalletError(
        'INVALID_ADDRESS',
        `Invalid ${fieldName} address.`
      );
    }
  }

  /**
   * Validate a decimal integer string.
   *
   * Decimal places and denomination rules must be enforced
   * by the BXS asset configuration.
   */
  _validateAmount(value, fieldName) {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      value.length > DEFAULTS.MAX_AMOUNT_LENGTH ||
      !/^(0|[1-9]\d*)$/.test(value)
    ) {
      throw new WalletError(
        'INVALID_AMOUNT',
        `${fieldName} must be a non-negative integer string in base units.`
      );
    }

    if (value === '0' && fieldName === 'amount') {
      throw new WalletError(
        'INVALID_AMOUNT',
        'Transaction amount must be greater than zero.'
      );
    }
  }

  /**
   * Validate nonce.
   */
  _validateNonce(nonce) {
    if (
      !Number.isSafeInteger(nonce) ||
      nonce < 0 ||
      nonce > DEFAULTS.MAX_NONCE
    ) {
      throw new WalletError(
        'INVALID_NONCE',
        'Nonce must be a non-negative safe integer.'
      );
    }
  }

  /**
   * Validate asset symbol.
   */
  _validateAsset(asset) {
    if (
      typeof asset !== 'string' ||
      !/^[A-Za-z0-9._-]{1,20}$/.test(asset)
    ) {
      throw new WalletError(
        'INVALID_ASSET',
        'Invalid asset symbol.'
      );
    }
  }

  /**
   * Validate memo.
   */
  _validateMemo(memo) {
    if (
      typeof memo !== 'string' ||
      Buffer.byteLength(memo, 'utf8') > 500
    ) {
      throw new WalletError(
        'INVALID_MEMO',
        'Memo must be a string no larger than 500 bytes.'
      );
    }
  }

  /**
   * Decode hexadecimal contract data.
   */
  _decodeHexData(data) {
    if (
      typeof data !== 'string' ||
      data.length % 2 !== 0 ||
      !/^[0-9a-fA-F]*$/.test(data)
    ) {
      throw new WalletError(
        'INVALID_CONTRACT_DATA',
        'Contract data must be a valid hexadecimal string.'
      );
    }

    const buffer = Buffer.from(data, 'hex');

    if (buffer.length > this.maxDataSize) {
      throw new WalletError(
        'CONTRACT_DATA_TOO_LARGE',
        'Contract data exceeds the maximum allowed size.'
      );
    }

    return buffer;
  }
}

module.exports = {
  TransactionBuilder,
  TRANSACTION_TYPES,
  TRANSACTION_DEFAULTS: DEFAULTS
};
