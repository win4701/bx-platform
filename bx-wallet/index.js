'use strict';

/**
 * BX Wallet public module entrypoint.
 * Browser UI is intentionally not imported here; it expects a DOM environment.
 */
const config = require('./wallet.config');

module.exports = Object.freeze({
  version: config.appVersion,
  config,
  Accounts: require('./accounts'),
  Address: require('./address'),
  HDWallet: require('./hd-wallet'),
  Keystore: require('./keystore'),
  Mnemonic: require('./mnemonic'),
  Recovery: require('./recovery'),
  Signing: require('./signing'),
  Assets: require('./assets/asset-manager'),
  TokenRegistry: require('./assets/token-registry'),
  BXSProvider: require('./network/bxs-provider'),
  NetworkConfig: require('./network/network-config'),
  RpcClient: require('./network/rpc-client'),
  TransactionBuilder: require('./transactions/transaction-builder'),
  TransactionHistory: require('./transactions/transaction-history'),
  TransactionSigner: require('./transactions/transaction-signer'),
  TransactionValidator: require('./transactions/transaction-validator'),
  StorageAdapter: require('./storage/storage-adapter'),
  WalletBackup: require('./storage/wallet-backup'),
  Encryption: require('./security/encryption'),
  KeyManagement: require('./security/key-management'),
  Session: require('./security/session'),
});
