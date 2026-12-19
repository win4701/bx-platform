import React from 'react';
import { StatusBar } from 'react-native';
import { BxWalletTabs } from './src/navigation';
import { BX_WALLET_THEME } from './src/theme/bxWalletTheme';

export default function App() {
  return (
    <>
      <StatusBar
        barStyle="light-content"
        backgroundColor={BX_WALLET_THEME.background}
      />
      <BxWalletTabs />
    </>
  );
}
