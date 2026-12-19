import fs from 'node:fs';
import path from 'node:path';

const EXPECTED_DECIMALS = 12n;
const EXPECTED_SCALE = 10n ** EXPECTED_DECIMALS;
const EXPECTED_CHAIN_ID = 1001;
const EXPECTED_BX_TOKENS = 1_000_000_000n;
const EXPECTED_BX_BASE = EXPECTED_BX_TOKENS * EXPECTED_SCALE;

const FORBIDDEN_ADDR_PATTERNS = [/example/i, /placeholder/i, /sample/i, /dummy/i, /todo/i];

function readJson(filePath) {
  const resolved = path.resolve(filePath);
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function assertAddress(addr, kind, addressPrefix, contractPrefix, label) {
  if (typeof addr !== 'string' || addr.length < 8) {
    throw new Error(`Invalid address for ${label}`);
  }
  const expectedPrefix = kind === 'contract' ? contractPrefix : addressPrefix;
  if (!addr.startsWith(expectedPrefix)) {
    throw new Error(`Address for ${label} must start with "${expectedPrefix}", got "${addr}"`);
  }
  if (FORBIDDEN_ADDR_PATTERNS.some((rx) => rx.test(addr))) {
    throw new Error(`Forbidden example/placeholder address detected in ${label}: "${addr}"`);
  }
}

function verifyGenesis(genesisPath) {
  const raw = readJson(genesisPath);
  if (raw.symbol !== 'BX') throw new Error(`Expected symbol BX, got ${raw.symbol}`);
  if (raw.chainId !== EXPECTED_CHAIN_ID) throw new Error(`Expected chainId ${EXPECTED_CHAIN_ID}, got ${raw.chainId}`);
  if (BigInt(raw.decimals) !== EXPECTED_DECIMALS) throw new Error(`Expected decimals ${EXPECTED_DECIMALS}, got ${raw.decimals}`);

  const totalSupply = BigInt(raw.totalSupply);
  const baseSupply = BigInt(raw.baseSupply);
  if (totalSupply !== EXPECTED_BX_TOKENS) throw new Error(`Expected totalSupply ${EXPECTED_BX_TOKENS}, got ${totalSupply}`);
  if (baseSupply !== EXPECTED_BX_BASE) throw new Error(`Expected baseSupply ${EXPECTED_BX_BASE}, got ${baseSupply}`);

  const addrPrefix = raw.addressPrefix ?? 'bx';
  const contractPrefix = raw.contractPrefix ?? 'xb';
  if (addrPrefix !== 'bx' || contractPrefix !== 'xb') {
    throw new Error(`Invalid prefixes: address=${addrPrefix}, contract=${contractPrefix}`);
  }

  let allocSum = 0n;
  for (const [key, entry] of Object.entries(raw.allocations ?? {})) {
    assertAddress(entry.address, entry.kind, addrPrefix, contractPrefix, `allocations.${key}`);
    allocSum += BigInt(entry.amount);
  }
  if (allocSum > totalSupply) {
    throw new Error(`Allocations sum (${allocSum}) exceeds totalSupply (${totalSupply})`);
  }

  return {
    symbol: raw.symbol,
    chainId: raw.chainId,
    decimals: Number(EXPECTED_DECIMALS),
    totalSupply: totalSupply.toString(),
    baseSupply: baseSupply.toString(),
    allocationsTotal: allocSum.toString(),
  };
}

function verifyAssets(assetsPath) {
  const raw = readJson(assetsPath);
  if (raw.chainId !== EXPECTED_CHAIN_ID) throw new Error(`Assets chainId mismatch: ${raw.chainId}`);
  const defaultDecimals = BigInt(raw.defaultDecimals ?? EXPECTED_DECIMALS);
  if (defaultDecimals !== EXPECTED_DECIMALS) {
    throw new Error(`Assets defaultDecimals must be ${EXPECTED_DECIMALS}, got ${defaultDecimals}`);
  }

  const expectedMap = new Map([
    ['EUBX', 50_000_000_000n],
    ['STR', 30_000_000_000n],
    ['XBC', 20_000_000_000n],
    ['Vy', 100_000_000_000n],
  ]);

  if (!Array.isArray(raw.assets) || raw.assets.length !== expectedMap.size) {
    throw new Error(`Expected ${expectedMap.size} assets in ${assetsPath}`);
  }

  let totalAssetsBase = 0n;
  const seen = new Set();

  for (const asset of raw.assets) {
    if (seen.has(asset.symbol)) throw new Error(`Duplicate asset symbol: ${asset.symbol}`);
    seen.add(asset.symbol);

    const expectedTokens = expectedMap.get(asset.symbol);
    if (!expectedTokens) throw new Error(`Unexpected asset symbol: ${asset.symbol}`);

    const decimals = BigInt(asset.decimals ?? defaultDecimals);
    const scale = 10n ** decimals;
    const tokens = BigInt(asset.totalSupply);
    const base = BigInt(asset.baseSupply);

    if (tokens !== expectedTokens) {
      throw new Error(`Supply mismatch for ${asset.symbol}: expected ${expectedTokens}, got ${tokens}`);
    }
    if (base !== tokens * scale) {
      throw new Error(`baseSupply mismatch for ${asset.symbol}: expected ${tokens * scale}, got ${base}`);
    }
    if (asset.symbol === 'EUBX' && asset.peg !== '1 EUR') {
      throw new Error(`EUBX peg must be "1 EUR", got "${asset.peg}"`);
    }

    totalAssetsBase += base;
  }

  return {
    count: raw.assets.length,
    symbols: [...seen],
    totalAssetsBase: totalAssetsBase.toString(),
  };
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node scripts/verify-bx-genesis.mjs <genesis.json> [assets.json]');
  process.exit(1);
}

const genesisResult = verifyGenesis(args[0]);
console.log('BX_GENESIS_OK', genesisResult);

if (args[1]) {
  const assetsResult = verifyAssets(args[1]);
  console.log('BXS_ASSETS_OK', assetsResult);
}
