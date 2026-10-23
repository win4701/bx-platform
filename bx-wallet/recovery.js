'use strict';

const crypto = require('node:crypto');

class RecoveryEngine {
  constructor(options = {}) {
    this.mnemonic = options.mnemonic;
    this.accounts = options.accounts;
    this.keystore = options.keystore;
    this.config = options.config || {};
  }

  async recoverFromMnemonic(phrase, passphrase = '') {
    if (!this.mnemonic || !this.mnemonic.validate(phrase)) throw new Error('INVALID_MNEMONIC');
    const seed = await this.mnemonic.seed(phrase, passphrase);
    const account = await this.accounts.derive(seed, 0);
    return { recovered: true, method: 'MNEMONIC', account };
  }

  async recoverFromSeed(seed) {
    if (!seed) throw new Error('SEED_REQUIRED');
    const account = await this.accounts.derive(seed, 0);
    return { recovered: true, method: 'SEED', account };
  }

  async recoverFromKeystore(keystore, password) {
    const payload = await this.keystore.decrypt(keystore, password);
    return { recovered: true, method: 'KEYSTORE', account: payload };
  }

  async verifyKeystore(keystore, password) {
    return this.keystore.verify(keystore, password);
  }

  async createBackupPackage({ address, keystore, metadata = {} }) {
    const body = { version: 2, network: this.config.NETWORK || 'BXS', address, keystore, metadata };
    const checksum = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
    return { ...body, checksum, createdAt: new Date().toISOString() };
  }

  verifyBackupPackage(backup) {
    if (!backup || typeof backup !== 'object' || !backup.keystore || !backup.address) return false;
    const { checksum, createdAt, ...body } = backup;
    const expected = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const a = Buffer.from(String(checksum || ''), 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  exportPackage(backup) { return JSON.stringify(backup, null, 2); }

  importPackage(payload) {
    const backup = JSON.parse(payload);
    if (!this.verifyBackupPackage(backup)) throw new Error('INVALID_BACKUP_PACKAGE');
    return backup;
  }
}

module.exports = RecoveryEngine;
