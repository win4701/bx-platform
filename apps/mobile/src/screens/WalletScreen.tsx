import React from 'react';
import { View, Text } from 'react-native';
import { BXS_MOBILE_CONFIG, getVyAssetConfig } from '../config/bxs-assets';
import { MobileAccountService } from '../services/account.service';

interface WalletScreenProps {
  userId: string;
  address: string;
  rawVyBalance: string; // base units (10^12)
}

export function formatVyBaseUnits(rawBalance: string, decimals = 12): string {
  const base = BigInt(rawBalance);
  const scale = 10n ** BigInt(decimals);
  const whole = base / scale;
  const fraction = (base % scale).toString().padStart(decimals, '0').slice(0, 4);
  return `${whole.toString()}.${fraction}`;
}

export function WalletScreen({ userId, address, rawVyBalance }: WalletScreenProps) {
  const service = new MobileAccountService();
  const vyAsset = getVyAssetConfig();
  const decimals = service.getDecimals();
  const account = service.createAccountPayload(userId, address);

  return (
    <View style={{ backgroundColor: '#03464F', padding: 16 }}>
      <Text style={{ color: '#FFFFFF', fontSize: 18 }}>
        {vyAsset.symbol} Wallet (Chain {account.chainId})
      </Text>
      <Text style={{ color: '#D0ECEF', marginTop: 6 }}>{account.address}</Text>
      <Text style={{ color: '#FFFFFF', fontSize: 24, marginTop: 12 }}>
        {formatVyBaseUnits(rawVyBalance, decimals)} {vyAsset.symbol}
      </Text>
      <Text style={{ color: '#9CC8CE', marginTop: 8 }}>
        Prefix: {BXS_MOBILE_CONFIG.addressPrefix} | Decimals: {decimals}
      </Text>
    </View>
  );
}
