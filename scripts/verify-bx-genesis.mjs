import fs from 'node:fs';

const DECIMALS = 12n;
const SCALE = 10n ** DECIMALS;
const EXPECTED_SUPPLY_TOKENS = 1_000_000_000n;
const EXPECTED_BASE_SUPPLY = EXPECTED_SUPPLY_TOKENS * SCALE;

function isValidAddress(addr, prefix) {
  return typeof addr === 'string' && new RegExp(`^${prefix}[a-zA-Z0-9]{10,}$`).test(addr);
}

function parseTokensToBaseUnits(amountStr) {
  const trimmed = String(amountStr).trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid token amount: ${amountStr}`);
  }
  const [whole, frac = ''] = trimmed.split('.');
  if (frac.length > Number(DECIMALS)) {
    throw new Error(`Too many decimal places (max ${DECIMALS}): ${amountStr}`);
  }
  const paddedFrac = frac.padEnd(Number(DECIMALS), '0');
  return BigInt(whole) * SCALE + BigInt(paddedFrac || '0');
}

const configPath = process.argv[2] || 'config/bx-genesis.json';
const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));

if (raw.symbol !== 'BX') throw new Error(`Expected symbol BX, got ${raw.symbol}`);
if (BigInt(raw.decimals) !== DECIMALS) throw new Error(`Expected decimals 12, got ${raw.decimals}`);
if (BigInt(raw.totalSupply) !== EXPECTED_SUPPLY_TOKENS) {
  throw new Error(`Expected totalSupply 1000000000, got ${raw.totalSupply}`);
}

const baseSupply = BigInt(raw.baseSupply);
if (baseSupply !== EXPECTED_BASE_SUPPLY) {
  throw new Error(`Base supply mismatch: ${baseSupply} !== ${EXPECTED_BASE_SUPPLY}`);
}

const allocations = raw.allocations || {};
let allocatedBase = 0n;
for (const [bucket, spec] of Object.entries(allocations)) {
  const addr = spec.address;
  const expectedPrefix = spec.kind === 'contract' ? 'xb' : 'bx';
  if (!isValidAddress(addr, expectedPrefix)) {
    throw new Error(`Invalid ${spec.kind} address for ${bucket}: ${addr}`);
  }
  allocatedBase += parseTokensToBaseUnits(spec.amount);
}

if (allocatedBase !== EXPECTED_BASE_SUPPLY) {
  throw new Error(`Allocations sum mismatch: ${allocatedBase} !== ${EXPECTED_BASE_SUPPLY}`);
}

console.log('BX_GENESIS_OK', {
  symbol: raw.symbol,
  chainId: raw.chainId,
  decimals: Number(DECIMALS),
  totalSupply: EXPECTED_SUPPLY_TOKENS.toString(),
  baseSupply: EXPECTED_BASE_SUPPLY.toString()
});
