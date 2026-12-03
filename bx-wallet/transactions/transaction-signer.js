
'use strict';

const { WalletError } = require('../utils/errors');

const DEFAULTS = Object.freeze({
  maxTransactionSize: 1024 * 1024,
  signatureEncoding: 'hex',
});

class TransactionSigner {
  constructor({
    signing,
    keyManagement,
    serializer,
    transactionValidator,
    config = {},
  } = {}) {
    if (!signing || typeof signing.signBytes !== 'function') {
      throw new WalletError(
        'INVALID_SIGNING_PROVIDER',
        'A valid signing provider is required.'
      );
    }

    if (!keyManagement ||
        typeof keyManagement.getKeyHandle !== 'function') {
      throw new WalletError(
        'INVALID_KEY_MANAGER',
        'A valid key management provider is required.'
      );
    }

    if (!serializer ||
        typeof serializer.serialize !== 'function') {
      throw new WalletError(
        'INVALID_SERIALIZER',
        'A transaction serializer is required.'
      );
    }

    if (!transactionValidator ||
        typeof transactionValidator.validate !== 'function') {
      throw new WalletError(
        'INVALID_VALIDATOR',
        'A transaction validator is required.'
      );
    }

    this.signing = signing;
    this.keyManagement = keyManagement;
    this.serializer = serializer;
    this.transactionValidator = transactionValidator;

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
    });

    if (
      !Number.isSafeInteger(this.config.maxTransactionSize) ||
      this.config.maxTransactionSize <= 0
    ) {
      throw new WalletError(
        'INVALID_CONFIG',
        'maxTransactionSize must be a positive safe integer.'
      );
    }

    this._signingInProgress = new Set();
  }

  /**
   * Sign a transaction using the key associated with its sender account.
   *
   * Returns:
   * {
   *   transaction,
   *   serializedTransaction,
   *   signature,
   *   publicKey,
   *   signedAt
   * }
   */
  async signTransaction(transaction, accountId) {
    this._validateAccountId(accountId);

    if (!transaction || typeof transaction !== 'object') {
      throw new WalletError(
        'INVALID_TRANSACTION',
        'A valid transaction object is required.'
      );
    }

    const sender = transaction.from;

    if (typeof sender !== 'string' || !sender.trim()) {
      throw new WalletError(
        'INVALID_TRANSACTION_SENDER',
        'Transaction sender is required.'
      );
    }

    if (this._signingInProgress.has(accountId)) {
      throw new WalletError(
        'SIGNING_IN_PROGRESS',
        'A signing operation is already running for this account.'
      );
    }

    this._signingInProgress.add(accountId);

    let serialized;

    try {
      await this._validateTransaction(transaction);

      const keyHandle = await this.keyManagement.getKeyHandle(accountId);

      if (typeof keyHandle !== 'string' || !keyHandle) {
        throw new WalletError(
          'INVALID_KEY_HANDLE',
          'The key manager returned an invalid key handle.'
        );
      }

      serialized = await this.serializer.serialize(transaction);

      if (!Buffer.isBuffer(serialized)) {
        throw new WalletError(
          'INVALID_SERIALIZATION',
          'The transaction serializer must return a Buffer.'
        );
      }

      if (
        serialized.length === 0 ||
        serialized.length > this.config.maxTransactionSize
      ) {
        throw new WalletError(
          'TRANSACTION_SIZE_INVALID',
          'Serialized transaction size is invalid.'
        );
      }

      const signingResult = await this.signing.signBytes({
        keyHandle,
        data: serialized,
      });

      this._validateSigningResult(signingResult);

      return Object.freeze({
        transaction: Object.freeze({ ...transaction }),
        serializedTransaction: Buffer.from(serialized),
        signature: signingResult.signature,
        publicKey: signingResult.publicKey,
        signedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'TRANSACTION_SIGNING_FAILED',
        'Failed to sign transaction.',
        { cause: error }
      );
    } finally {
      if (serialized) {
        serialized.fill(0);
      }

      this._signingInProgress.delete(accountId);
    }
  }

  /**
   * Verify a previously created signature.
   *
   * The verification provider must implement verifyBytes().
   */
  async verifySignedTransaction({
    transaction,
    signature,
    publicKey,
  } = {}) {
    if (!transaction || typeof transaction !== 'object') {
      throw new WalletError(
        'INVALID_TRANSACTION',
        'A valid transaction object is required.'
      );
    }

    this._validateHex(signature, 'signature');
    this._validateHex(publicKey, 'publicKey');

    if (typeof this.signing.verifyBytes !== 'function') {
      throw new WalletError(
        'VERIFICATION_UNSUPPORTED',
        'The signing provider does not support signature verification.'
      );
    }

    let serialized;

    try {
      await this._validateTransaction(transaction);

      serialized = await this.serializer.serialize(transaction);

      if (!Buffer.isBuffer(serialized) ||
          serialized.length === 0 ||
          serialized.length > this.config.maxTransactionSize) {
        throw new WalletError(
          'INVALID_SERIALIZATION',
          'Serialized transaction is invalid.'
        );
      }

      return await this.signing.verifyBytes({
        publicKey,
        data: serialized,
        signature,
      });
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'SIGNATURE_VERIFICATION_FAILED',
        'Failed to verify transaction signature.',
        { cause: error }
      );
    } finally {
      if (serialized) {
        serialized.fill(0);
      }
    }
  }

  /**
   * Validate the transaction before signing or verification.
   */
  async _validateTransaction(transaction) {
    const result = await this.transactionValidator.validate(transaction);

    if (result === false) {
      throw new WalletError(
        'TRANSACTION_VALIDATION_FAILED',
        'Transaction validation failed.'
      );
    }

    if (
      result &&
      typeof result === 'object' &&
      result.valid === false
    ) {
      throw new WalletError(
        'TRANSACTION_VALIDATION_FAILED',
        result.message || 'Transaction validation failed.'
      );
    }
  }

  _validateSigningResult(result) {
    if (!result || typeof result !== 'object') {
      throw new WalletError(
        'INVALID_SIGNING_RESULT',
        'The signing provider returned an invalid result.'
      );
    }

    this._validateHex(result.signature, 'signature');
    this._validateHex(result.publicKey, 'publicKey');
  }

  _validateHex(value, fieldName) {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      value.length % 2 !== 0 ||
      !/^[0-9a-fA-F]+$/.test(value)
    ) {
      throw new WalletError(
        'INVALID_HEX_VALUE',
        `${fieldName} must be a valid hexadecimal string.`
      );
    }
  }

  _validateAccountId(accountId) {
    if (
      typeof accountId !== 'string' ||
      !accountId.trim() ||
      accountId.length > 128
    ) {
      throw new WalletError(
        'INVALID_ACCOUNT_ID',
        'A valid account ID is required.'
      );
    }
  }
}

module.exports = {
  TransactionSigner,
  DEFAULTS,
};
