import React from 'react';
import { View, Text } from 'react-native';
import { BXS_MOBILE_CONFIG, getVyAssetConfig } from '../config/bxs-assets';
import { formatMobileNetworkBadge, getMobileBoundCoinMeta } from '../config/bxs-network-ui';
import { MobileAccountService } from '../services/account.service';
import { formatVyBaseUnits } from '../utils/formatVy';

interface WalletScreenProps {
  userId: string;
  address: string;
  rawVyBalance: string; // base units (10^12)
}

export function WalletScreen({ userId, address, rawVyBalance }: WalletScreenProps) {
  const service = new MobileAccountService();
  const vyAsset = getVyAssetConfig();
  const vyMeta = getMobileBoundCoinMeta(vyAsset.symbol);
  const decimals = vyMeta.decimals || service.getDecimals();
  const account = service.createAccountPayload(userId, address);

  return (
    <View style={{ backgroundColor: '#03464F', padding: 16 }}>
      <Text style={{ color: '#FFFFFF', fontSize: 18 }}>
        {vyAsset.symbol} Wallet (Chain {account.chainId})
      </Text>
      <Text style={{ color: '#D0ECEF', marginTop: 4 }}>
        {formatMobileNetworkBadge(vyAsset.symbol)}
      </Text>
      <Text style={{ color: '#FFFFFF', marginTop: 8 }}>{account.address}</Text>
      <Text style={{ color: '#FFFFFF', fontSize: 24, marginTop: 12 }}>
        {formatVyBaseUnits(rawVyBalance, decimals)} {vyAsset.symbol}
      </Text>
      <Text style={{ color: '#9CC8CE', marginTop: 8 }}>
        Prefix: {vyMeta.addressPrefix ?? BXS_MOBILE_CONFIG.addressPrefix} | Decimals: {decimals}
      </Text>
    </View>
  );
}
