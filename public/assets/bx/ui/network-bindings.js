import { getBoundCoins, getBoundCoinMeta, formatNetworkBadge } from '../data/network-ui.js';

export function applyCoinNetworkDataset(element, symbol) {
  if (!element || !symbol) return null;
  const meta = getBoundCoinMeta(symbol);
  if (!meta) return null;

  element.dataset.chainId = String(meta.chainId);
  element.dataset.decimals = String(meta.decimals);
  element.dataset.networkBound = String(meta.networkBound);
  if (meta.addressPrefix) {
    element.dataset.addressPrefix = meta.addressPrefix;
  }
  return meta;
}

export function renderWalletBadges(container, symbols = ['BX', 'EUBX', 'VY', 'STR', 'XBC']) {
  if (!container) return;
  const doc = container.ownerDocument;
  container.replaceChildren();

  for (const symbol of symbols) {
    const meta = getBoundCoinMeta(symbol);
    if (!meta) continue;

    const item = doc.createElement('div');
    item.className = 'bxs-wallet-asset';
    applyCoinNetworkDataset(item, symbol);

    const title = doc.createElement('span');
    title.textContent = meta.symbol;

    const badge = doc.createElement('small');
    badge.textContent = formatNetworkBadge(symbol);

    item.append(title, badge);
    container.appendChild(item);
  }
}

export function getMarketBoundRows() {
  return getBoundCoins().map((coin) => ({
    symbol: coin.symbol,
    name: coin.name,
    chainId: coin.chainId,
    decimals: coin.decimals,
    addressPrefix: coin.addressPrefix ?? null,
    networkBound: Boolean(coin.networkBound),
    market: Boolean(coin.market),
    wallet: Boolean(coin.wallet)
  }));
}
