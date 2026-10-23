
'use strict';

const { randomUUID } = require('node:crypto');
const { WalletError } = require('./utils/errors');

const DEFAULT_LABEL = 'Account';
const MAX_LABEL_LENGTH = 64;
const MAX_ACCOUNTS = 100;

function normalizeLabel(value) {
  if (value === undefined) {
    return DEFAULT_LABEL;
  }

  if (typeof value !== 'string') {
    throw new WalletError(
      'INVALID_INPUT',
      'Account label must be a string.'
    );
  }

  const label = value.trim();

  if (label.length === 0 || label.length > MAX_LABEL_LENGTH) {
    throw new WalletError(
      'INVALID_INPUT',
      `Account label must contain 1-${MAX_LABEL_LENGTH} characters.`
    );
  }

  return label;
}

function normalizeAddress(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new WalletError(
      'INVALID_ADDRESS',
      'The key provider returned an invalid address.'
    );
  }

  return value.trim();
}

function cloneAccount(account) {
  return Object.freeze({
    id: account.id,
    label: account.label,
    address: account.address,
    publicKey: account.publicKey,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  });
}

class Accounts {
  /**
   * @param {{
   *   keyProvider: {
   *     createAccount: Function,
   *     validateAddress?: Function
   *   },
   *   maxAccounts?: number
   * }} options
   */
  constructor({ keyProvider, maxAccounts = MAX_ACCOUNTS } = {}) {
    if (
      !keyProvider ||
      typeof keyProvider.createAccount !== 'function'
    ) {
      throw new WalletError(
        'INVALID_INPUT',
        'A compatible keyProvider with createAccount() is required.'
      );
    }

    if (
      !Number.isSafeInteger(maxAccounts) ||
      maxAccounts < 1 ||
      maxAccounts > MAX_ACCOUNTS
    ) {
      throw new WalletError(
        'INVALID_INPUT',
        `maxAccounts must be between 1 and ${MAX_ACCOUNTS}.`
      );
    }

    this.keyProvider = keyProvider;
    this.maxAccounts = maxAccounts;
    this.accounts = new Map();
    this.addressIndex = new Map();
  }

  /**
   * Creates an account through the configured key provider.
   * The provider must keep private-key material secure.
   *
   * Expected provider result:
   * {
   *   address: string,
   *   publicKey?: string
   * }
   *
   * @param {{ label?: string }} options
   * @returns {Promise<object>}
   */
  async createAccount({ label } = {}) {
    if (this.accounts.size >= this.maxAccounts) {
      throw new WalletError(
        'ACCOUNT_LIMIT_REACHED',
        'The maximum number of accounts has been reached.',
        { status: 409 }
      );
    }

    const normalizedLabel = normalizeLabel(label);

    let result;

    try {
      result = await this.keyProvider.createAccount();
    } catch (error) {
      throw new WalletError(
        'ACCOUNT_CREATION_FAILED',
        'Unable to create an account.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    }

    if (!result || typeof result !== 'object') {
      throw new WalletError(
        'ACCOUNT_CREATION_FAILED',
        'The key provider returned an invalid account.',
        { status: 500, expose: false }
      );
    }

    const address = normalizeAddress(result.address);

    if (
      this.keyProvider.validateAddress &&
      !(await this.keyProvider.validateAddress(address))
    ) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'The key provider returned an address that failed validation.',
        { status: 500, expose: false }
      );
    }

    // Prevent duplicate addresses, ignoring case for lookup.
    // Confirm that case-insensitive comparison matches BXS rules.
    const addressKey = address.toLowerCase();

    if (this.addressIndex.has(addressKey)) {
      throw new WalletError(
        'ACCOUNT_EXISTS',
        'An account with this address already exists.',
        { status: 409 }
      );
    }

    if (
      result.publicKey !== undefined &&
      typeof result.publicKey !== 'string'
    ) {
      throw new WalletError(
        'ACCOUNT_CREATION_FAILED',
        'The key provider returned an invalid public key.',
        { status: 500, expose: false }
      );
    }

    const now = new Date().toISOString();

    const account = {
      id: randomUUID(),
      label: normalizedLabel,
      address,
      publicKey: result.publicKey ?? null,
      createdAt: now,
      updatedAt: now,
    };

    this.accounts.set(account.id, account);
    this.addressIndex.set(addressKey, account.id);

    return cloneAccount(account);
  }

  /**
   * Returns all accounts without private-key material.
   *
   * @returns {object[]}
   */
  listAccounts() {
    return Array.from(this.accounts.values(), cloneAccount);
  }

  /**
   * Finds an account by its internal ID.
   *
   * @param {string} accountId
   * @returns {object}
   */
  getAccount(accountId) {
    this._requireId(accountId);

    const account = this.accounts.get(accountId);

    if (!account) {
      throw new WalletError(
        'ACCOUNT_NOT_FOUND',
        'Account was not found.',
        { status: 404 }
      );
    }

    return cloneAccount(account);
  }

  /**
   * Renames an account without changing its address or keys.
   *
   * @param {string} accountId
   * @param {string} label
   * @returns {object}
   */
  renameAccount(accountId, label) {
    this._requireId(accountId);

    const account = this.accounts.get(accountId);

    if (!account) {
      throw new WalletError(
        'ACCOUNT_NOT_FOUND',
        'Account was not found.',
        { status: 404 }
      );
    }

    account.label = normalizeLabel(label);
    account.updatedAt = new Date().toISOString();

    return cloneAccount(account);
  }

  /**
   * Removes account metadata from this manager.
   *
   * This does NOT delete keys from the key provider or blockchain.
   *
   * @param {string} accountId
   * @returns {{ id: string, removed: boolean }}
   */
  removeAccount(accountId) {
    this._requireId(accountId);

    const account = this.accounts.get(accountId);

    if (!account) {
      throw new WalletError(
        'ACCOUNT_NOT_FOUND',
        'Account was not found.',
        { status: 404 }
      );
    }

    this.accounts.delete(accountId);
    this.addressIndex.delete(account.address.toLowerCase());

    return {
      id: accountId,
      removed: true,
    };
  }

  _requireId(accountId) {
    if (
      typeof accountId !== 'string' ||
      accountId.trim().length === 0
    ) {
      throw new WalletError(
        'INVALID_INPUT',
        'Account ID must be a non-empty string.'
      );
    }
  }
}

module.exports = {
  Accounts,
};
