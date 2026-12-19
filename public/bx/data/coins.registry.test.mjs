import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BXS_CHAIN_ID,
  COIN_INDEX,
  COINS,
  validateCoins
} from './coins.js';

const rootDir = process.cwd();
const genesis = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'config/bx-genesis.json'), 'utf8')
);
const assetsConfig = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'config/bxs-assets.json'), 'utf8')
);

const assetsList = Array.isArray(assetsConfig)
  ? assetsConfig
  : Array.isArray(assetsConfig.assets)
    ? assetsConfig.assets
    : Object.entries(assetsConfig.assets || assetsConfig).map(([symbol, value]) => ({
        symbol,
        ...value
      }));

test('coins registry passes structural validation with zero duplicates', () => {
  const result = validateCoins();
  assert.equal(result.valid, true, `Validation errors: ${result.errors.join(', ')}`);
  assert.equal(result.total, COINS.length);
  assert.equal(BXS_CHAIN_ID, 1001);
});

test('BX matches bx-genesis.json supply, decimals, and chainId via BigInt', () => {
  const bxCoin = COIN_INDEX.BX;
  assert.ok(bxCoin, 'BX missing from COIN_INDEX');
  assert.equal(bxCoin.chainId, genesis.chainId ?? 1001);
  assert.equal(bxCoin.decimals, genesis.decimals ?? 12);
  assert.equal(bxCoin.addressPrefix, 'bx');

  const expectedSupply = BigInt(genesis.totalSupply ?? 1000000000);
  assert.equal(BigInt(bxCoin.supply), expectedSupply);
});

test('BXS assets match config/bxs-assets.json supplies and 12 decimals', () => {
  for (const asset of assetsList) {
    const symbol = String(asset.symbol || '').toUpperCase();
    if (!symbol) continue;

    const coin = COIN_INDEX[symbol];
    assert.ok(coin, `${symbol} missing from COIN_INDEX`);
    assert.equal(coin.chainId, 1001, `${symbol} chainId mismatch`);
    assert.equal(coin.decimals, asset.decimals ?? 12, `${symbol} decimals mismatch`);

    if (asset.totalSupply !== undefined || asset.supply !== undefined) {
      const expected = BigInt(asset.totalSupply ?? asset.supply);
      assert.equal(
        BigInt(coin.supply),
        expected,
        `${symbol} supply mismatch against bxs-assets.json`
      );
    }
  }
});
