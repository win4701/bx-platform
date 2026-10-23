'use strict';

// Compatibility facade. The placeholder derivation here is intentionally
// disabled: never invent a private-key derivation algorithm for a real chain.
class AccountsEngine {
  constructor(options = {}) {
    this.config = options.config || {};
    this.deriver = options.deriver || null;
    this.accounts = new Map();
    this.defaultAccount = null;
  }

  async create(seed, metadata = {}) {
    if (!this.deriver || typeof this.deriver.derive !== 'function') {
      throw new Error('ACCOUNT_DERIVER_NOT_CONFIGURED');
    }
    if (!seed) throw new Error('SEED_REQUIRED');
    const account = await this.deriver.derive(seed, metadata.index || 0, metadata.path);
    this.accounts.set(account.address, account);
    if (!this.defaultAccount) this.defaultAccount = account.address;
    return account;
  }

  async derive(seed, index = 0, path) {
    return this.create(seed, { index, path });
  }

  get(address) { return this.accounts.get(address) || null; }
  exists(address) { return this.accounts.has(address); }

  list() {
    return [...this.accounts.values()].map(({ privateKey, seed, ...account }) => account);
  }

  setDefault(address) {
    if (!this.accounts.has(address)) throw new Error('ACCOUNT_NOT_FOUND');
    this.defaultAccount = address;
    return true;
  }

  default() {
    const account = this.defaultAccount ? this.accounts.get(this.defaultAccount) : null;
    if (!account) return null;
    const { privateKey, seed, ...publicAccount } = account;
    return publicAccount;
  }

  exportPublic(address) {
    const account = this.accounts.get(address);
    if (!account) return null;
    const { privateKey, seed, ...publicAccount } = account;
    return publicAccount;
  }

  remove(address) {
    if (address === this.defaultAccount) throw new Error('CANNOT_REMOVE_DEFAULT_ACCOUNT');
    return this.accounts.delete(address);
  }
}

module.exports = AccountsEngine;
