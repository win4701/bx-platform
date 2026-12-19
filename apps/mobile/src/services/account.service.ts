import {
  BXS_MOBILE_CONFIG,
  getVyAssetConfig,
  isValidBxAddress,
} from '../config/bxs-assets';

export interface MobileAccountRecord {
  userId: string;
  address: string;
  chainId: number;
  assetSymbol: string;
  decimals: number;
}

export class MobileAccountService {
  private readonly vyAsset = getVyAssetConfig();

  getDecimals(): number {
    return this.vyAsset.decimals ?? BXS_MOBILE_CONFIG.defaultDecimals;
  }

  assertWalletAddress(address: string): void {
    if (!isValidBxAddress(address)) {
      throw new Error(
        `Invalid Vy wallet address for chain ${BXS_MOBILE_CONFIG.chainId}: expected prefix "${BXS_MOBILE_CONFIG.addressPrefix}"`
      );
    }
  }

  createAccountPayload(userId: string, address: string): MobileAccountRecord {
    this.assertWalletAddress(address);

    return {
      userId,
      address,
      chainId: BXS_MOBILE_CONFIG.chainId,
      assetSymbol: this.vyAsset.symbol,
      decimals: this.getDecimals(),
    };
  }

  toVyBaseUnits(wholeTokens: string | bigint): bigint {
    const scale = 10n ** BigInt(this.getDecimals());
    return BigInt(wholeTokens) * scale;
  }
}
