'use strict';

const crypto = require('node:crypto');
const { stableJson } = require('./utils/encoding');

class SigningEngine {
  constructor(options = {}) {
    this.config = options.config || {};
    this.algorithm = 'ed25519';
  }

  generateKeyPair() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    return {
      publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
      privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' })
    };
  }

  canonicalPayload(payload) {
    return Buffer.from(typeof payload === 'string' ? payload : stableJson(payload), 'utf8');
  }

  sign(payload, privateKeyPem) {
    return crypto.sign(null, this.canonicalPayload(payload), privateKeyPem).toString('hex');
  }

  verify(payload, signatureHex, publicKeyPem) {
    if (typeof signatureHex !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(signatureHex)) return false;
    try {
      return crypto.verify(null, this.canonicalPayload(payload), publicKeyPem, Buffer.from(signatureHex, 'hex'));
    } catch {
      return false;
    }
  }

  transactionPayload(tx) {
    const required = ['from', 'to', 'amount', 'fee', 'nonce'];
    for (const field of required) {
      if (tx[field] === undefined || tx[field] === null) throw new TypeError(`Missing transaction field: ${field}`);
    }
    return {
      version: tx.version ?? 1,
      network: tx.network,
      from: tx.from,
      to: tx.to,
      amount: String(tx.amount),
      fee: String(tx.fee),
      nonce: String(tx.nonce),
      timestamp: tx.timestamp
    };
  }

  signTransaction(transaction, privateKeyPem) {
    return this.sign(this.transactionPayload(transaction), privateKeyPem);
  }

  verifyTransaction(transaction, signature, publicKeyPem) {
    try { return this.verify(this.transactionPayload(transaction), signature, publicKeyPem); } catch { return false; }
  }

  signMessage(message, privateKeyPem) { return this.sign(message, privateKeyPem); }
  verifyMessage(message, signature, publicKeyPem) { return this.verify(message, signature, publicKeyPem); }
}

module.exports = SigningEngine;
