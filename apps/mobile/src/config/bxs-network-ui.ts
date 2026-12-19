import { BXS_MOBILE_CONFIG, getVyAssetConfig } from './bxs-assets';

export type BxsAddressPrefix = 'bx' | 'xb';

export interface MobileBoundCoinMeta {
  symbol: string;
  name: string;
  chainId: number;
  decimals: number;
  addressPrefix: BxsAddressPrefix | null;
  kind: 'native' | 'wallet' | 'contract' | 'external';
  networkBound: boolean;
}

const MOBILE_ASSET_BINDINGS: Record<string, Omit<MobileBoundCoinMeta, 'symbol' | 'chainId'>> = {
  BX: {
    name: 'Bloxio',
    decimals: 12,
    addressPrefix: 'bx',
    kind: 'native',
    networkBound: true
  },
  EUBX: {
    name: 'Bloxio euro',
    decimals: 12,
    addressPrefix: 'xb',
    kind: 'contract',
    networkBound: true
  },
  VY: {
    name: 'Vyvo',
    decimals: 12,
    addressPrefix: 'bx',
    kind: 'wallet',
    networkBound: true
  },
  STR: {
    name: 'STR',
    decimals: 12,
    addressPrefix: 'xb',
    kind: 'contract',
    networkBound: true
  },
  XBC: {
    name: 'Bloxio Casino',
    decimals: 12,
    addressPrefix: 'xb',
    kind: 'contract',
    networkBound: true
  }
};

export function getMobileBoundCoinMeta(symbol: string): MobileBoundCoinMeta {
  const key = String(symbol || '').trim().toUpperCase();
  const bound = MOBILE_ASSET_BINDINGS[key];

  if (bound) {
    return {
      symbol: key,
      chainId: BXS_MOBILE_CONFIG.chainId,
      ...bound
    };
  }

  const vyFallback = getVyAssetConfig();
  return {
    symbol: key || vyFallback.symbol,
    name: key || vyFallback.name,
    chainId: BXS_MOBILE_CONFIG.chainId,
    decimals: 18,
    addressPrefix: null,
    kind: 'external',
    networkBound: false
  };
}

export function formatMobileNetworkBadge(symbol: string): string {
  const meta = getMobileBoundCoinMeta(symbol);
  if (!meta.networkBound) {
    return `Chain ${meta.chainId} · External`;
  }
  const prefixLabel = meta.addressPrefix ? `${meta.addressPrefix}…` : 'bxs';
  return `BXS #${meta.chainId} · ${prefixLabel} · ${meta.decimals}d`;
}

export function listMobileBoundCoins(): MobileBoundCoinMeta[] {
  return Object.keys(MOBILE_ASSET_BINDINGS).map((symbol) => getMobileBoundCoinMeta(symbol));
}
