'use strict';
class Swift {
  status() { return { configured:false, connected:false, transport:'not-installed' }; }
  async send(message) { void message; throw new Error('SWIFT production transport is not configured; approved connectivity and certified transport are required'); }
}
module.exports = { Swift };
