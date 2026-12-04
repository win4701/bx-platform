
'use strict';

const { randomUUID } = require('node:crypto');
const { WalletError } = require('../utils/errors');

const MAX_ACCOUNTS = 100;
const MAX_NAME_LENGTH = 40;

/**
 * Account Manager
 *
 * Responsibilities:
 * - Create and manage account metadata.
 * - Select the active account.
 * - Set the default account.
 * - Prevent duplicate account addresses.
 *
 * Important:
 * This module does NOT generate private keys, derive addresses,
 * or sign transactions. Those operations belong to dedicated modules.
 *
 * Storage contract:
 * {
 *   load(): Promise<Array>,
 *   save(accounts): Promise<void>
 * }
 *
 * Optional addressProvider contract:
 * {
 *   validateAddress(address): boolean | Promise<boolean>
 * }
 */
class AccountManager {
  constructor({ storage, addressProvider = null } = {}) {
    if (!storage || typeof storage.load !== 'function' ||
        typeof storage.save !== 'function') {
      throw new WalletError(
        'INVALID_STORAGE',
        'A storage adapter with load() and save() methods is required.'
      );
    }

    if (
      addressProvider &&
      typeof addressProvider.validateAddress !== 'function'
    ) {
      throw new WalletError(
        'INVALID_ADDRESS_PROVIDER',
        'addressProvider must implement validateAddress().'
      );
    }

    this.storage = storage;
    this.addressProvider = addressProvider;

    this.activeAccountId = null;
    this.initialized = false;

    // Serialize writes to avoid concurrent account updates.
    this.operationQueue = Promise.resolve();
  }

  /**
   * Initialize the manager and load saved accounts.
   */
  async initialize() {
    return this._runExclusive(async () => {
      if (this.initialized) {
        return this.listAccounts();
      }

      const accounts = await this.storage.load();

      if (!Array.isArray(accounts)) {
        throw new WalletError(
          'INVALID_ACCOUNT_DATA',
          'Stored account data must be an array.'
        );
      }

      this._validateStoredAccounts(accounts);

      const defaultAccount = accounts.find(account => account.isDefault);
      this.activeAccountId = defaultAccount?.id || accounts[0]?.id || null;

      this.initialized = true;

      return this.listAccounts();
    });
  }

  /**
   * Add an account.
   *
   * The address must be generated and verified by another module.
   */
  async addAccount({
    name,
    address,
    derivationPath = null,
    accountIndex = null
  } = {}) {
    return this._runExclusive(async () => {
      this._assertInitialized();

      const cleanName = this._validateName(name);
      const cleanAddress = await this._validateAddress(address);

      if (accountIndex !== null) {
        if (
          !Number.isSafeInteger(accountIndex) ||
          accountIndex < 0
        ) {
          throw new WalletError(
            'INVALID_ACCOUNT_INDEX',
            'Account index must be a non-negative safe integer.'
          );
        }
      }

      if (
        derivationPath !== null &&
        (typeof derivationPath !== 'string' ||
          derivationPath.length > 200)
      ) {
        throw new WalletError(
          'INVALID_DERIVATION_PATH',
          'Derivation path must be a string of at most 200 characters.'
        );
      }

      const accounts = await this.storage.load();

      if (accounts.length >= MAX_ACCOUNTS) {
        throw new WalletError(
          'ACCOUNT_LIMIT_REACHED',
          `A maximum of ${MAX_ACCOUNTS} accounts is allowed.`
        );
      }

      const duplicate = accounts.some(
        account => account.address.toLowerCase() === cleanAddress.toLowerCase()
      );

      if (duplicate) {
        throw new WalletError(
          'ACCOUNT_ALREADY_EXISTS',
          'An account with this address already exists.'
        );
      }

      const now = new Date().toISOString();
      const isFirstAccount = accounts.length === 0;

      const account = {
        id: randomUUID(),
        name: cleanName,
        address: cleanAddress,
        derivationPath,
        accountIndex,
        isDefault: isFirstAccount,
        createdAt: now,
        updatedAt: now
      };

      accounts.push(account);

      await this.storage.save(accounts);

      if (isFirstAccount) {
        this.activeAccountId = account.id;
      }

      return this._clone(account);
    });
  }

  /**
   * Return all accounts.
   */
  async listAccounts() {
    this._assertInitialized();

    const accounts = await this.storage.load();

    return accounts.map(account => ({
      ...this._clone(account),
      isActive: account.id === this.activeAccountId
    }));
  }

  /**
   * Get an account by its ID.
   */
  async getAccount(accountId) {
    this._assertInitialized();
    this._validateId(accountId);

    const accounts = await this.storage.load();
    const account = accounts.find(item => item.id === accountId);

    if (!account) {
      throw new WalletError(
        'ACCOUNT_NOT_FOUND',
        'The requested account does not exist.'
      );
    }

    return {
      ...this._clone(account),
      isActive: account.id === this.activeAccountId
    };
  }

  /**
   * Get the currently active account.
   */
  async getActiveAccount() {
    this._assertInitialized();

    if (!this.activeAccountId) {
      return null;
    }

    return this.getAccount(this.activeAccountId);
  }

  /**
   * Select an account as active.
   */
  async setActiveAccount(accountId) {
    return this._runExclusive(async () => {
      this._assertInitialized();
      this._validateId(accountId);

      const accounts = await this.storage.load();
      const exists = accounts.some(account => account.id === accountId);

      if (!exists) {
        throw new WalletError(
          'ACCOUNT_NOT_FOUND',
          'Cannot select an account that does not exist.'
        );
      }

      this.activeAccountId = accountId;

      return this.getAccount(accountId);
    });
  }

  /**
   * Rename an account.
   */
  async renameAccount(accountId, newName) {
    return this._runExclusive(async () => {
      this._assertInitialized();
      this._validateId(accountId);

      const cleanName = this._validateName(newName);
      const accounts = await this.storage.load();

      const account = accounts.find(item => item.id === accountId);

      if (!account) {
        throw new WalletError(
          'ACCOUNT_NOT_FOUND',
          'The requested account does not exist.'
        );
      }

      account.name = cleanName;
      account.updatedAt = new Date().toISOString();

      await this.storage.save(accounts);

      return this._clone(account);
    });
  }

  /**
   * Mark an account as the default account.
   */
  async setDefaultAccount(accountId) {
    return this._runExclusive(async () => {
      this._assertInitialized();
      this._validateId(accountId);

      const accounts = await this.storage.load();
      const target = accounts.find(item => item.id === accountId);

      if (!target) {
        throw new WalletError(
          'ACCOUNT_NOT_FOUND',
          'The requested account does not exist.'
        );
      }

      const now = new Date().toISOString();

      for (const account of accounts) {
        account.isDefault = account.id === accountId;
        account.updatedAt = now;
      }

      await this.storage.save(accounts);

      return this._clone(target);
    });
  }

  /**
   * Delete an account.
   *
   * This deletes account metadata only. It does not securely erase
   * backups, private keys, or external key-store records.
   */
  async removeAccount(accountId) {
    return this._runExclusive(async () => {
      this._assertInitialized();
      this._validateId(accountId);

      const accounts = await this.storage.load();
      const index = accounts.findIndex(
        account => account.id === accountId
      );

      if (index === -1) {
        throw new WalletError(
          'ACCOUNT_NOT_FOUND',
          'The requested account does not exist.'
        );
      }

      const [removedAccount] = accounts.splice(index, 1);

      if (removedAccount.isDefault && accounts.length > 0) {
        accounts[0].isDefault = true;
      }

      await this.storage.save(accounts);

      if (this.activeAccountId === accountId) {
        const defaultAccount = accounts.find(
          account => account.isDefault
        );

        this.activeAccountId = defaultAccount?.id ||
          accounts[0]?.id ||
          null;
      }

      return {
        id: removedAccount.id,
        removed: true,
        remainingAccounts: accounts.length
      };
    });
  }

  /**
   * Validate stored account records.
   */
  _validateStoredAccounts(accounts) {
    const ids = new Set();
    const addresses = new Set();
    let defaultCount = 0;

    for (const account of accounts) {
      if (
        !account ||
        typeof account !== 'object' ||
        typeof account.id !== 'string' ||
        typeof account.name !== 'string' ||
        typeof account.address !== 'string' ||
        typeof account.isDefault !== 'boolean' ||
        !account.id.trim() || account.id.length > 128 ||
        !account.name.trim() || account.name.length > MAX_NAME_LENGTH ||
        !account.address.trim() || account.address.length > 256
      ) {
        throw new WalletError(
          'INVALID_ACCOUNT_DATA',
          'One or more stored accounts have an invalid structure.'
        );
      }

      if (ids.has(account.id)) {
        throw new WalletError(
          'DUPLICATE_ACCOUNT_ID',
          'Stored accounts contain duplicate IDs.'
        );
      }

      const normalizedAddress = account.address.toLowerCase();

      if (addresses.has(normalizedAddress)) {
        throw new WalletError(
          'DUPLICATE_ACCOUNT_ADDRESS',
          'Stored accounts contain duplicate addresses.'
        );
      }

      ids.add(account.id);
      addresses.add(normalizedAddress);

      if (account.isDefault === true) {
        defaultCount += 1;
      }
    }

    if (defaultCount > 1) {
      throw new WalletError(
        'MULTIPLE_DEFAULT_ACCOUNTS',
        'Only one default account is allowed.'
      );
    }

    if (accounts.length > MAX_ACCOUNTS) {
      throw new WalletError(
        'ACCOUNT_LIMIT_REACHED',
        'Stored account count exceeds the configured limit.'
      );
    }
  }

  /**
   * Validate an account name.
   */
  _validateName(name) {
    if (typeof name !== 'string') {
      throw new WalletError(
        'INVALID_ACCOUNT_NAME',
        'Account name must be a string.'
      );
    }

    const cleanName = name.trim();

    if (
      cleanName.length === 0 ||
      cleanName.length > MAX_NAME_LENGTH
    ) {
      throw new WalletError(
        'INVALID_ACCOUNT_NAME',
        `Account name must contain 1-${MAX_NAME_LENGTH} characters.`
      );
    }

    return cleanName;
  }

  /**
   * Validate an address.
   *
   * Actual BXS address rules must be implemented by addressProvider.
   */
  async _validateAddress(address) {
    if (
      typeof address !== 'string' ||
      address.trim().length === 0 ||
      address.length > 256
    ) {
      throw new WalletError(
        'INVALID_ADDRESS',
        'A valid account address is required.'
      );
    }

    const cleanAddress = address.trim();

    if (this.addressProvider) {
      const isValid = await this.addressProvider.validateAddress(
        cleanAddress
      );

      if (isValid !== true) {
        throw new WalletError(
          'INVALID_ADDRESS',
          'The address does not match the configured network rules.'
        );
      }
    }

    return cleanAddress;
  }

  _validateId(accountId) {
    if (
      typeof accountId !== 'string' ||
      accountId.trim().length === 0
    ) {
      throw new WalletError(
        'INVALID_ACCOUNT_ID',
        'A valid account ID is required.'
      );
    }
  }

  _assertInitialized() {
    if (!this.initialized) {
      throw new WalletError(
        'ACCOUNT_MANAGER_NOT_INITIALIZED',
        'Call initialize() before using the account manager.'
      );
    }
  }

  _clone(value) {
    return structuredClone(value);
  }

  /**
   * Run mutations one at a time.
   */
  _runExclusive(operation) {
    const result = this.operationQueue.then(operation);

    this.operationQueue = result.catch(() => {});

    return result;
  }
}

module.exports = {
  AccountManager,
  MAX_ACCOUNTS,
  MAX_NAME_LENGTH
};
