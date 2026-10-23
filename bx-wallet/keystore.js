'use strict';

const crypto = require('node:crypto');

class KeystoreEngine {
  constructor(options = {}) {
    this.algorithm = 'aes-256-gcm';
    this.iterations = options.iterations || 600000;
    if (!Number.isInteger(this.iterations) || this.iterations < 310000) {
      throw new TypeError('PBKDF2 iterations must be at least 310000');
    }
  }

  deriveKey(password, salt, iterations = this.iterations) {
    if (typeof password !== 'string' || password.length < 1) throw new TypeError('Password is required');
    return crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  }

  async encrypt(payload, password) {
    const salt = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const key = this.deriveKey(password, salt);
    try {
      const cipher = crypto.createCipheriv(this.algorithm, key, iv);
      const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      return {
        version: 2,
        algorithm: this.algorithm,
        kdf: 'pbkdf2-sha256',
        iterations: this.iterations,
        salt: salt.toString('hex'),
        iv: iv.toString('hex'),
        tag: cipher.getAuthTag().toString('hex'),
        ciphertext: ciphertext.toString('hex'),
        createdAt: new Date().toISOString()
      };
    } finally {
      key.fill(0);
    }
  }

  async decrypt(keystore, password) {
    if (!keystore || keystore.algorithm !== this.algorithm || keystore.kdf !== 'pbkdf2-sha256' ||
        !Number.isInteger(keystore.iterations) || keystore.iterations < 310000) {
      throw new Error('Unsupported or invalid keystore');
    }
    const salt = Buffer.from(keystore.salt || '', 'hex');
    const iv = Buffer.from(keystore.iv || '', 'hex');
    const tag = Buffer.from(keystore.tag || '', 'hex');
    const ciphertext = Buffer.from(keystore.ciphertext || '', 'hex');
    if (salt.length !== 32 || iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
      throw new Error('Malformed keystore');
    }
    const key = this.deriveKey(password, salt, keystore.iterations);
    try {
      const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return JSON.parse(plaintext.toString('utf8'));
    } finally {
      key.fill(0);
    }
  }

  async verify(keystore, password) {
    try { await this.decrypt(keystore, password); return true; } catch { return false; }
  }

  async changePassword(keystore, oldPassword, newPassword) {
    const payload = await this.decrypt(keystore, oldPassword);
    return this.encrypt(payload, newPassword);
  }

  export(keystore) { return JSON.stringify(keystore, null, 2); }
  import(json) {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid keystore JSON');
    return parsed;
  }
}

module.exports = KeystoreEngine;
