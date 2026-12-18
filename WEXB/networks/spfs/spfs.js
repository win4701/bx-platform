'use strict';
class Spfs {
  status() { return { configured:false, connected:false, transport:'not-installed' }; }
  async send(message) { void message; throw new Error('SPFS production transport is not configured; authorized access and technical integration are required'); }
}
module.exports = { Spfs };
