import React, { useMemo, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  FlatList,
  Switch,
  StyleSheet,
  useWindowDimensions
} from 'react-native';
import { BX_WALLET_THEME } from '../theme/bxWalletTheme';
import { formatMobileNetworkBadge, listMobileBoundCoins } from '../config/bxs-network-ui';

export function BxManageTokensScreen() {
  const { width } = useWindowDimensions();
  const maxWidth = width >= 768 ? 720 : width;

  const [query, setQuery] = useState('');
  const [enabledMap, setEnabledMap] = useState<Record<string, boolean>>({
    BX: true,
    EUBX: true,
    VY: true,
    STR: true,
    XBC: false
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listMobileBoundCoins().filter(
      (coin) =>
        !q ||
        coin.symbol.toLowerCase().includes(q) ||
        coin.name.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { maxWidth, alignSelf: 'center', width: '100%' }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Manage Tokens</Text>
          <Text style={styles.plus}>+</Text>
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={BX_WALLET_THEME.textSecondary}
          style={styles.search}
        />

        <FlatList
          data={rows}
          keyExtractor={(item) => item.symbol}
          renderItem={({ item }) => {
            const isOn = Boolean(enabledMap[item.symbol]);
            return (
              <View style={styles.row}>
                <View>
                  <Text style={styles.name}>
                    {item.name} <Text style={styles.symbol}>{item.symbol}</Text>
                  </Text>
                  <Text style={styles.sub}>{formatMobileNetworkBadge(item.symbol)}</Text>
                </View>
                <Switch
                  value={isOn}
                  onValueChange={(next) =>
                    setEnabledMap((prev) => ({ ...prev, [item.symbol]: next }))
                  }
                  trackColor={{
                    false: BX_WALLET_THEME.surfaceElevated,
                    true: BX_WALLET_THEME.buttonAccent
                  }}
                  thumbColor={BX_WALLET_THEME.buttonText}
                />
              </View>
            );
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BX_WALLET_THEME.background },
  container: { flex: 1, paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14
  },
  title: { color: BX_WALLET_THEME.textPrimary, fontSize: 18, fontWeight: '600' },
  plus: { color: BX_WALLET_THEME.textPrimary, fontSize: 22 },
  search: {
    backgroundColor: BX_WALLET_THEME.surface,
    color: BX_WALLET_THEME.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BX_WALLET_THEME.border
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BX_WALLET_THEME.border
  },
  name: { color: BX_WALLET_THEME.textPrimary, fontSize: 15, fontWeight: '500' },
  symbol: { color: BX_WALLET_THEME.textSecondary, fontSize: 13 },
  sub: { color: BX_WALLET_THEME.textSecondary, fontSize: 12, marginTop: 2 }
});
