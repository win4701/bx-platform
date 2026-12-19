import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions
} from 'react-native';
import { BX_WALLET_THEME } from '../theme/bxWalletTheme';
import { formatMobileNetworkBadge } from '../config/bxs-network-ui';

export function BxSwapScreen() {
  const { width } = useWindowDimensions();
  const maxWidth = width >= 768 ? 720 : width;

  const [fromSymbol, setFromSymbol] = useState<'VY' | 'BX'>('VY');
  const [toSymbol, setToSymbol] = useState<'EUBX' | 'STR'>('EUBX');
  const [amount, setAmount] = useState('100');

  const flipPair = () => {
    setFromSymbol((prev) => (prev === 'VY' ? 'BX' : 'VY'));
    setToSymbol((prev) => (prev === 'EUBX' ? 'STR' : 'EUBX'));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { maxWidth, alignSelf: 'center', width: '100%' }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{BX_WALLET_THEME.appName} · Swap</Text>
          <Text style={styles.badge}>{formatMobileNetworkBadge(fromSymbol)}</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.muted}>You Pay</Text>
            <Text style={styles.muted}>Balance: 1,250.00 {fromSymbol}</Text>
          </View>
          <View style={styles.row}>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              style={styles.input}
              placeholder="0.0"
              placeholderTextColor={BX_WALLET_THEME.textSecondary}
            />
            <Text style={styles.symbol}>{fromSymbol} ⌄</Text>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={flipPair}
          style={styles.flipBtn}
        >
          <Text style={styles.flipGlyph}>⇅</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.muted}>You Receive</Text>
            <Text style={styles.muted}>Chain #1001 · 12d</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.output}>{amount || '0.0'}</Text>
            <Text style={styles.symbol}>{toSymbol} ⌄</Text>
          </View>
        </View>

        <View style={styles.detailsRow}>
          <Text style={styles.muted}>Details</Text>
          <Text style={styles.muted}>1 {fromSymbol} ≈ 1.00 {toSymbol} &gt;</Text>
        </View>

        <TouchableOpacity activeOpacity={0.85} style={styles.ctaBtn}>
          <Text style={styles.ctaText}>Review Swap</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BX_WALLET_THEME.background },
  container: { flex: 1, padding: 16 },
  header: { alignItems: 'center', marginBottom: 16 },
  title: { color: BX_WALLET_THEME.textPrimary, fontSize: 17, fontWeight: '600' },
  badge: { color: BX_WALLET_THEME.textSecondary, fontSize: 11, marginTop: 4 },
  card: {
    backgroundColor: BX_WALLET_THEME.surface,
    borderColor: BX_WALLET_THEME.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { color: BX_WALLET_THEME.textSecondary, fontSize: 13 },
  input: { color: BX_WALLET_THEME.textPrimary, fontSize: 28, fontWeight: '600', flex: 1, marginTop: 8 },
  output: { color: BX_WALLET_THEME.textPrimary, fontSize: 28, fontWeight: '600', marginTop: 8 },
  symbol: { color: BX_WALLET_THEME.textPrimary, fontSize: 16, fontWeight: '600', marginTop: 8 },
  flipBtn: {
    alignSelf: 'center',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: BX_WALLET_THEME.buttonAccent,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: -14,
    zIndex: 2
  },
  flipGlyph: { color: BX_WALLET_THEME.buttonText, fontSize: 18, fontWeight: '700' },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: BX_WALLET_THEME.surface,
    borderRadius: 12,
    padding: 14,
    marginTop: 14
  },
  ctaBtn: {
    marginTop: 20,
    backgroundColor: BX_WALLET_THEME.buttonAccent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center'
  },
  ctaText: { color: BX_WALLET_THEME.buttonText, fontSize: 16, fontWeight: '600' }
});
