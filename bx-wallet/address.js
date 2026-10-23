'use strict';

// IMPORTANT: this is a provisional address codec. Confirm the canonical BXS
// network address format before using it for real transfers.
const crypto = require('node:crypto');

class Address {
  static PREFIX = 'BXS';

  static checksum(body) {
    return crypto.createHash('sha256').update(body).digest('hex').slice(0, 8).toUpperCase();
  }

  static generate(publicKeyBytes) {
    const input = Buffer.isBuffer(publicKeyBytes) ? publicKeyBytes : Buffer.from(publicKeyBytes);
    const sha = crypto.createHash('sha256').update(input).digest();
    const hash = crypto.createHash('ripemd160').update(sha).digest('hex').toUpperCase();
    const body = `${Address.PREFIX}${hash}`;
    return body + Address.checksum(body);
  }

  static validate(address) {
    if (typeof address !== 'string' || !address.startsWith(Address.PREFIX)) return false;
    const normalized = address.toUpperCase();
    if (!/^BXS[0-9A-F]{40}[0-9A-F]{8}$/.test(normalized)) return false;
    const body = normalized.slice(0, -8);
    return normalized.slice(-8) === Address.checksum(body);
  }

  static normalize(address) {
    if (typeof address !== 'string') throw new TypeError('Address must be a string');
    return address.trim().toUpperCase();
  }

  static equals(a, b) {
    try { return Address.normalize(a) === Address.normalize(b); } catch { return false; }
  }

  static decode(address) {
    if (!Address.validate(address)) return null;
    return Buffer.from(address.slice(Address.PREFIX.length, -8), 'hex');
  }

  static short(address) {
    if (typeof address !== 'string' || address.length < 20) return '';
    return `${address.slice(0, 10)}...${address.slice(-8)}`;
  }
}

module.exports = Address;
