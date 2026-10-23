'use strict';

// Browser UI entrypoint only. Do not bundle Node.js private-key code or
// expose mnemonic/keystore secrets to remote scripts.
if (typeof document !== 'undefined') {
  const status = document.getElementById('wallet-status');
  if (status) status.textContent = 'BXS Wallet V3 scaffold loaded. Wallet engine integration is not configured.';
}
