import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const rawConfig = JSON.parse(
  fs.readFileSync(path.resolve('config/bxs-assets.json'), 'utf8')
);
const vy = rawConfig.assets.find((a) => a.symbol === 'Vy');

test('BXS mobile config matches Vy 12-decimal spec', () => {
  assert.equal(rawConfig.chainId, 1001);
  assert.equal(rawConfig.addressPrefix, 'bx');
  assert.equal(rawConfig.contractPrefix, 'xb');
  assert.ok(vy, 'Vy asset must exist');
  assert.equal(BigInt(vy.baseSupply), BigInt(vy.totalSupply) * 10n ** 12n);
});

test('bx address prefix rule rejects non-bx addresses', () => {
  const isValid = (addr) =>
    typeof addr === 'string' && addr.startsWith('bx') && addr.length >= 8;

  assert.equal(isValid('bx9f4a8c2d7e1b6035a9c4d2e8'), true);
  assert.equal(isValid('xb7c3e9a1f5d8246b0e3a7c1d9'), false);
  assert.equal(isValid('bx123'), false);
});
