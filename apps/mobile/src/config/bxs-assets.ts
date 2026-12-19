import rawAssets from '../../../../config/bxs-assets.json';

export interface BxsAssetEntry {
  symbol: string;
  kind?: 'wallet' | 'contract';
  address?: string;
  peg?: string;
  decimals?: number;
  totalSupply: string;
  baseSupply: string;
}

export interface MobileBxsAssetsConfig {
  chainId: number;
  defaultDecimals: number;
  addressPrefix: string;
  contractPrefix: string;
  nativeAsset: {
    symbol: string;
    totalSupply: string;
    baseSupply: string;
  };
  assets: BxsAssetEntry[];
}

const config = rawAssets as MobileBxsAssetsConfig;

if (config.chainId !== 1001) {
  throw new Error(`Unsupported BXS chainId in mobile bundle: ${config.chainId}`);
}
if (config.addressPrefix !== 'bx' || config.contractPrefix !== 'xb') {
  throw new Error('Invalid address/contract prefixes in mobile bundle');
}

export const BXS_MOBILE_CONFIG = config;

export function getVyAssetConfig(): BxsAssetEntry {
  const vy = config.assets.find((a) => a.symbol === 'Vy');
  if (!vy) throw new Error('Vy asset missing in bundled config');
  return vy;
}

export function isValidBxAddress(address: string): boolean {
  return (
    typeof address === 'string' &&
    address.startsWith(config.addressPrefix) &&
    address.length >= 8
  );
}
