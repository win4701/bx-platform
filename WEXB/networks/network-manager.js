'use strict';
const { Swift } = require('./swift/swift');
const { Cips } = require('./cips/cips');
const { Spfs } = require('./spfs/spfs');
class NetworkManager {
  constructor({ enabledNetworks = [], adapters = {} } = {}) {
    this.enabled = new Set(enabledNetworks);
    this.adapters = new Map([['SWIFT',adapters.SWIFT || new Swift()],['CIPS',adapters.CIPS || new Cips()],['SPFS',adapters.SPFS || new Spfs()]]);
  }
  get(name) {
    const key = String(name || '').toUpperCase();
    if (!this.adapters.has(key)) throw new Error(`Unsupported network: ${key}`);
    if (!this.enabled.has(key)) throw new Error(`${key} is not enabled in WEXB configuration`);
    return this.adapters.get(key);
  }
  status() { return [...this.adapters].map(([name, adapter]) => ({name, enabled:this.enabled.has(name), ...adapter.status()})); }
}
module.exports = { NetworkManager };
