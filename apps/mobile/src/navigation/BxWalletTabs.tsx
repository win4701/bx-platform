import React, { useMemo, useState } from 'react';
import {
  SafeAreaView,
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  useWindowDimensions
} from 'react-native';
import { BX_WALLET_THEME } from '../theme/bxWalletTheme';
import {
  BxWalletHomeScreen,
  BxSwapScreen,
  BxActivityScreen,
  BxManageTokensScreen,
  BxWalletConnectScreen
} from '../screens';
import type { BxWalletActionKey } from '../components/BxActionRow';

export type BxTabKey = 'wallet' | 'swap' | 'activity' | 'tokens' | 'connect';

const TABS: Array<{ key: BxTabKey; label: string; glyph: string }> = [
  { key: 'wallet', label: 'Wallet', glyph: '◈' },
  { key: 'swap', label: 'Swap', glyph: '⇅' },
  { key: 'activity', label: 'Activity', glyph: '◷' },
  { key: 'tokens', label: 'Tokens', glyph: '⊞' },
  { key: 'connect', label: 'Connect', glyph: '⌁' }
];

const DEFAULT_ASSETS = [
  { symbol: 'BX', name: 'Bloxio', balance: '1,250.000000 BX', usdValue: '$1,250.00', changePct: '+1.40%' },
  { symbol: 'VY', name: 'Vyvo', balance: '4,800.000000 VY', usdValue: '$960.00', changePct: '+2.15%' },
  { symbol: 'EUBX', name: 'Bloxio euro', balance: '500.000000 EUBX', usdValue: '$540.00', changePct: '+0.35%' },
  { symbol: 'STR', name: 'STR', balance: '310.000000 STR', usdValue: '$155.00', changePct: '-0.40%' }
];

export function BxWalletTabs() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [activeTab, setActiveTab] = useState<BxTabKey>('wallet');

  const handleHomeAction = (action: BxWalletActionKey) => {
    if (action === 'swap') {
      setActiveTab('swap');
    } else if (action === 'receive') {
      setActiveTab('connect');
    } else if (action === 'buy') {
      setActiveTab('tokens');
    } else {
      setActiveTab('activity');
    }
  };

  const screenNode = useMemo(() => {
    switch (activeTab) {
      case 'swap':
        return <BxSwapScreen />;
      case 'activity':
        return <BxActivityScreen />;
      case 'tokens':
        return <BxManageTokensScreen />;
      case 'connect':
        return <BxWalletConnectScreen />;
      case 'wallet':
      default:
        return (
          <BxWalletHomeScreen
            walletName="Wallet #1"
            totalUsd="$2,905.00"
            deltaLabel="+$38.20 (1.33%)"
            assets={DEFAULT_ASSETS}
            onAction={handleHomeAction}
          />
        );
    }
  }, [activeTab]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.body}>{screenNode}</View>

      <View style={[styles.barWrap, isTablet && styles.barWrapTablet]}>
        <View style={[styles.bar, isTablet && styles.barTablet]}>
          {TABS.map((tab) => {
            const focused = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.85}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabBtn, focused && styles.tabBtnActive]}
              >
                <Text style={[styles.glyph, focused && styles.glyphActive]}>{tab.glyph}</Text>
                <Text style={[styles.label, focused && styles.labelActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BX_WALLET_THEME.background },
  body: { flex: 1 },
  barWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BX_WALLET_THEME.border,
    backgroundColor: BX_WALLET_THEME.surface,
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  barWrapTablet: { alignItems: 'center' },
  bar: { flexDirection: 'row', justifyContent: 'space-around' },
  barTablet: { width: 720, gap: 8 },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 12
  },
  tabBtnActive: {
    backgroundColor: BX_WALLET_THEME.buttonAccent
  },
  glyph: { color: BX_WALLET_THEME.textSecondary, fontSize: 16 },
  glyphActive: { color: BX_WALLET_THEME.buttonText, fontWeight: '700' },
  label: { color: BX_WALLET_THEME.textSecondary, fontSize: 11, marginTop: 2 },
  labelActive: { color: BX_WALLET_THEME.buttonText, fontWeight: '600' }
});
