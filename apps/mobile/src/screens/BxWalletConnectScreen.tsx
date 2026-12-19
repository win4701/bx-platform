import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  useWindowDimensions
} from 'react-native';
import { BX_WALLET_THEME } from '../theme/bxWalletTheme';
import { formatMobileNetworkBadge } from '../config/bxs-network-ui';

const DAPPS = [
  { id: '1', name: 'BXS Swap', url: 'swap.bxs.network' },
  { id: '2', name: 'Vyvo Hub', url: 'vyvo.bxs.network' },
  { id: '3', name: 'BXS Bridge', url: 'bridge.bxs.network' }
];

export function BxWalletConnectScreen() {
  const { width } = useWindowDimensions();
  const maxWidth = width >= 768 ? 720 : width;
  const [status, setStatus] = useState('Ready · Chain #1001');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { maxWidth, alignSelf: 'center', width: '100%' }]}>
        <View style={styles.header}>
          <Text style={styles.title}>WalletConnect</Text>
          <Text style={styles.badge}>{formatMobileNetworkBadge('BX')}</Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setStatus('URI pasted from clipboard')}
            style={styles.actionBtn}
          >
            <Text style={styles.actionText}>Paste</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setStatus('QR scanner armed')}
            style={styles.actionBtn}
          >
            <Text style={styles.actionText}>Scan QR Code</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.status}>{status}</Text>

        <FlatList
          data={DAPPS}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setStatus(`Connected to ${item.name}`)}
              style={styles.dappCard}
            >
              <Text style={styles.dappName}>{item.name}</Text>
              <Text style={styles.dappUrl}>{item.url}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BX_WALLET_THEME.background },
  container: { flex: 1, paddingHorizontal: 16 },
  header: { alignItems: 'center', paddingVertical: 14 },
  title: { color: BX_WALLET_THEME.textPrimary, fontSize: 18, fontWeight: '600' },
  badge: { color: BX_WALLET_THEME.textSecondary, fontSize: 11, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  actionBtn: {
    flex: 1,
    backgroundColor: BX_WALLET_THEME.buttonAccent,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center'
  },
  actionText: { color: BX_WALLET_THEME.buttonText, fontWeight: '600', fontSize: 14 },
  status: { color: BX_WALLET_THEME.textSecondary, fontSize: 12, marginBottom: 12 },
  dappCard: {
    backgroundColor: BX_WALLET_THEME.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BX_WALLET_THEME.border
  },
  dappName: { color: BX_WALLET_THEME.textPrimary, fontSize: 15, fontWeight: '600' },
  dappUrl: { color: BX_WALLET_THEME.textSecondary, fontSize: 12, marginTop: 2 }
});
