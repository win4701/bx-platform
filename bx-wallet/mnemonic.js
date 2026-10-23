'use strict';

const bip39 = require('bip39');
const crypto = require('node:crypto');

class MnemonicEngine {
  async generate(strength = 256) {
    if (![128, 160, 192, 224, 256].includes(strength)) {
      throw new TypeError('BIP39 strength must be 128, 160, 192, 224 or 256');
    }
    return bip39.generateMnemonic(strength);
  }

  validate(mnemonic) {
    return typeof mnemonic === 'string' && bip39.validateMnemonic(mnemonic.normalize('NFKD'));
  }

  async seed(mnemonic, passphrase = '') {
    if (!this.validate(mnemonic)) throw new Error('Invalid mnemonic');
    if (typeof passphrase !== 'string') throw new TypeError('Passphrase must be a string');
    return bip39.mnemonicToSeed(mnemonic.normalize('NFKD'), passphrase.normalize('NFKD'));
  }

  entropy(bytes = 32) {
    if (![16, 20, 24, 28, 32].includes(bytes)) throw new TypeError('Invalid BIP39 entropy size');
    return crypto.randomBytes(bytes).toString('hex');
  }

  fromEntropy(entropy) {
    if (typeof entropy !== 'string' || !/^(?:[0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{48}|[0-9a-f]{56}|[0-9a-f]{64})$/i.test(entropy)) {
      throw new TypeError('Invalid BIP39 entropy');
    }
    return bip39.entropyToMnemonic(entropy);
  }

  toEntropy(mnemonic) {
    if (!this.validate(mnemonic)) throw new Error('Invalid mnemonic');
    return bip39.mnemonicToEntropy(mnemonic);
  }

  words(mnemonic) {
    return typeof mnemonic === 'string' && mnemonic.trim() ? mnemonic.trim().split(/\s+/).length : 0;
  }

  strength(mnemonic) {
    const map = { 12: 128, 15: 160, 18: 192, 21: 224, 24: 256 };
    return this.validate(mnemonic) ? (map[this.words(mnemonic)] || 0) : 0;
  }

  recoveryCheck(mnemonic) {
    return { valid: this.validate(mnemonic), words: this.words(mnemonic), strength: this.strength(mnemonic) };
  }

  health() {
    return { online: true, standard: 'BIP39', timestamp: Date.now() };
  }
}

module.exports = MnemonicEngine;
