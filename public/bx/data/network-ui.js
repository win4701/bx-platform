import { BXS_NETWORK_BINDING, bindCoinsToBxsNetwork } from './network-binding.js';
import { COINS, getCoin } from './coins.js';

export function getBoundCoins() {
  return bindCoinsToBxsNetwork(COINS, BXS_NETWORK_BINDING);
}

export function getBoundCoinMeta(symbol) {
  const coin = getCoin(symbol);
  if (!coin) return null;

  const meta = BXS_NETWORK_BINDING.assets[coin.symbol] || null;
  return {
    symbol: coin.symbol,
    name: coin.name,
    chainId: BXS_NETWORK_BINDING.chainId,
    decimals: meta ? meta.decimals : (coin.decimals ?? 18),
    addressPrefix: meta ? meta.prefix : (coin.addressPrefix ?? null),
    kind: meta ? meta.kind : 'external',
    networkBound: Boolean(meta),
    wallet: Boolean(coin.wallet),
    swap: Boolean(coin.swap),
    market: Boolean(coin.market)
  };
}

export function formatNetworkBadge(symbol) {
  const meta = getBoundCoinMeta(symbol);
  if (!meta) return '';
  if (!meta.networkBound) return `Chain ${meta.chainId} · External`;
  return `BXS #${meta.chainId} · ${meta.addressPrefix}… · ${meta.decimals}d`;
}
