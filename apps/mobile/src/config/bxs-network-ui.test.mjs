import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatMobileNetworkBadge,
  getMobileBoundCoinMeta,
  listMobileBoundCoins
} from './bxs-network-ui.ts';

test('mobile network UI bridge binds core BXS assets to chain 1001 and 12 decimals', () => {
  const coins = listMobileBoundCoins();
  assert.deepEqual(
    coins.map((c) => c.symbol),
    ['BX', 'EUBX', 'VY', 'STR', 'XBC']
  );

  assert.equal(getMobileBoundCoinMeta('VY').addressPrefix, 'bx');
  assert.equal(getMobileBoundCoinMeta('EUBX').addressPrefix, 'xb');
  assert.match(formatMobileNetworkBadge('BX'), /BXS #1001 · bx… · 12d/);
  assert.equal(getMobileBoundCoinMeta('USDT').networkBound, false);
});
