# BX Wallet — V4.2.0

## Scope
This archive contains **only the `bx-wallet/` folder** from the supplied BXS Network project, upgraded to package version `4.2.0`.

## V4.2.0 changes
- Updated package identity and release version to `4.2.0`.
- Updated runtime wallet configuration version to `4.2.0`.
- Added `index.js` as a stable CommonJS public entrypoint for the existing wallet modules. The browser UI (`wallet.js`) is deliberately not loaded by this Node.js entrypoint.
- Added release-level tests for version metadata, immutable configuration defaults, and public module exports.
- Preserved the existing folder layout, module implementations, tests, and browser assets.

## Usage
```js
const BXWallet = require('./bx-wallet');

console.log(BXWallet.version);
const accounts = new BXWallet.Accounts.AccountManager(/* existing module options */);
```
Use the constructors and options documented in the corresponding module files; this entrypoint does not alter their contracts.

## Tests
Run with Node.js 20 or later:
```bash
npm test
npm run check:all
```

## Security and integration notes
- This package is a wallet component library, not a hosted wallet service.
- The BXS RPC provider requires a real, authorized BXS-compatible RPC endpoint. A configured URL does not establish network connectivity or validate the remote chain.
- Address syntax checks are not a substitute for the authoritative BXS network address/checksum validator.
- Recovery phrases and private keys must never be logged, sent to analytics, or committed to source control. Keep backups offline and test recovery before storing significant value.
- The existing UI expects a separately configured `window.BXWalletCore`; this archive does not invent a backend API or silently connect the UI to the Node.js module layer.
- No live-chain transaction, hardware-wallet, audit, or production deployment certification is claimed.
