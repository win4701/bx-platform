import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  SectionList,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions
} from 'react-native';
import { BX_WALLET_THEME } from '../theme/bxWalletTheme';

interface BxTxItem {
  id: string;
  type: 'Received' | 'Sent' | 'Stake';
  counterparty: string;
  amountLabel: string;
  positive?: boolean;
}

const SECTIONS: Array<{ title: string; data: BxTxItem[] }> = [
  {
    title: 'December 19, 2026',
    data: [
      {
        id: '1',
        type: 'Received',
        counterparty: 'From bx9a4...7k2p',
        amountLabel: '+250.000000 VY',
        positive: true
      },
      {
        id: '2',
        type: 'Stake',
        counterparty: 'To xb71c...4m9a',
        amountLabel: '500.000000 BX'
      }
    ]
  },
  {
    title: 'December 18, 2026',
    data: [
      {
        id: '3',
        type: 'Sent',
        counterparty: 'To bx3d8...1n4q',
        amountLabel: '-120.000000 EUBX'
      }
    ]
  }
];

export function BxActivityScreen() {
  const { width } = useWindowDimensions();
  const maxWidth = width >= 768 ? 720 : width;
  const [filter, setFilter] = useState<'All' | 'Received' | 'Sent'>('All');

  const filtered = SECTIONS.map((sec) => ({
    ...sec,
    data: filter === 'All' ? sec.data : sec.data.filter((item) => item.type === filter)
  })).filter((sec) => sec.data.length > 0);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { maxWidth, alignSelf: 'center', width: '100%' }]}>
        <View style={styles.topRow}>
          <Text style={styles.title}>Activity</Text>
          <View style={styles.filters}>
            {(['All', 'Received', 'Sent'] as const).map((key) => {
              const active = filter === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setFilter(key)}
                  style={[
                    styles.filterPill,
                    active && { backgroundColor: BX_WALLET_THEME.buttonAccent }
                  ]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>{key}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <SectionList
          sections={filtered}
          keyExtractor={(item) => item.id}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionHeader}>{section.title}</Text>
          )}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {item.type === 'Received' ? '↓' : item.type === 'Sent' ? '↑' : '◈'}
                  </Text>
                </View>
                <View>
                  <Text style={styles.txType}>{item.type}</Text>
                  <Text style={styles.txSub}>{item.counterparty}</Text>
                </View>
              </View>
              <Text style={[styles.amount, item.positive && styles.positive]}>
                {item.amountLabel}
              </Text>
            </View>
          )}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BX_WALLET_THEME.background },
  container: { flex: 1, paddingHorizontal: 16 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14
  },
  title: { color: BX_WALLET_THEME.textPrimary, fontSize: 18, fontWeight: '600' },
  filters: { flexDirection: 'row', gap: 6 },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: BX_WALLET_THEME.surface
  },
  filterText: { color: BX_WALLET_THEME.textSecondary, fontSize: 12 },
  filterTextActive: { color: BX_WALLET_THEME.buttonText, fontWeight: '600' },
  sectionHeader: { color: BX_WALLET_THEME.textSecondary, fontSize: 12, marginTop: 14, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: BX_WALLET_THEME.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: BX_WALLET_THEME.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: { color: BX_WALLET_THEME.textPrimary, fontSize: 15, fontWeight: '600' },
  txType: { color: BX_WALLET_THEME.textPrimary, fontSize: 15, fontWeight: '500' },
  txSub: { color: BX_WALLET_THEME.textSecondary, fontSize: 12, marginTop: 2 },
  amount: { color: BX_WALLET_THEME.textPrimary, fontSize: 14, fontWeight: '600' },
  positive: { color: BX_WALLET_THEME.positive }
});
