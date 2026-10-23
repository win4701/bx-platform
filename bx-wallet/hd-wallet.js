'use strict';

// HD derivation is deliberately delegated to an audited, chain-compatible
// deriver. A hash(seed + path) is NOT BIP32/SLIP-0010 derivation.
class HDWallet {
  constructor(options = {}) {
    this.storage = options.storage;
    this.cache = options.cache;
    this.config = options.config || {};
    this.deriver = options.deriver || null;
    this.master = null;
    this.accounts = new Map();
  }

  async create(seed) {
    if (!Buffer.isBuffer(seed) && typeof seed !== 'string') throw new TypeError('Seed must be a Buffer or string');
    this.master = { seed: Buffer.isBuffer(seed) ? Buffer.from(seed) : seed, createdAt: Date.now() };
    await this.persist();
    return { initialized: true, createdAt: this.master.createdAt };
  }

  async import(master) {
    if (!master || (!Buffer.isBuffer(master.seed) && typeof master.seed !== 'string')) {
      throw new TypeError('Invalid master wallet');
    }
    this.master = { seed: Buffer.isBuffer(master.seed) ? Buffer.from(master.seed) : master.seed, createdAt: master.createdAt || Date.now() };
    await this.persist();
    return true;
  }

  async derive(index = 0, path = `m/44'/7331'/0'/0/${index}`) {
    if (!this.master) throw new Error('MASTER_WALLET_NOT_INITIALIZED');
    if (!this.deriver || typeof this.deriver.derive !== 'function') throw new Error('HD_DERIVER_NOT_CONFIGURED');
    const account = await this.deriver.derive(this.master.seed, path);
    this.accounts.set(account.address, account);
    return account;
  }

  account(address) { return this.accounts.get(address) || null; }
  accountsList() {
    return [...this.accounts.values()].map(({ privateKey, seed, ...a }) => a);
  }
  remove(address) { return this.accounts.delete(address); }
  exists(address) { return this.accounts.has(address); }
  nextIndex() { return this.accounts.size; }
  async next() { return this.derive(this.nextIndex()); }

  async persist() {
    if (this.storage && typeof this.storage.set === 'function') {
      // Do not persist plaintext seeds through a generic storage adapter.
      throw new Error('PLAINTEXT_MASTER_PERSISTENCE_DISABLED: use encrypted key storage');
    }
  }

  async warmCache() {
    if (this.cache && typeof this.cache.set === 'function') {
      await this.cache.set('wallet.accounts', this.accountsList());
    }
  }

  health() { return { online: true, masterInitialized: Boolean(this.master), accounts: this.accounts.size }; }
}

module.exports = HDWallet;
