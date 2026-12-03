'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('central config exports all existing modules and V4.2.0', () => {
  const config = require('../');
  assert.equal(config.VERSION, '4.2.0');
  for (const key of ['network', 'server', 'security', 'database', 'storage']) {
    assert.ok(config[key]);
  }
});

test('network identity retains BXS mainnet defaults', () => {
  const network = require('../network');
  assert.equal(network.network.chainId, 7777);
  assert.equal(network.network.symbol, 'BX');
  assert.equal(network.version, '4.2.0');
});

test('configuration objects expose version metadata', () => {
  for (const file of ['server', 'security', 'database', 'storage']) {
    assert.equal(require(`../${file}`).version, '4.2.0');
  }
});
