
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

const {
  StorageAdapter,
} = require('../storage/storage-adapter');

const {
  Encryption,
} = require('../security/encryption');

const {
  WalletBackup,
} = require('../storage/wallet-backup');

const {
  SessionManager,
} = require('../security/session');

const {
  AccountManager,
} = require('../accounts/account-manager');

const {
  KeyManagement,
} = require('../security/key-management');

function createMemoryStorage() {
  return new StorageAdapter({
    driver: 'memory',
  });
}

function createMockAccount(id = 'account-1') {
  return {
    id,
    name: 'Main Account',
    address: `BXS${id}`,
    isDefault: true,
  };
}

test('StorageAdapter initializes successfully', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  assert.equal(await storage.has('wallet'), false);

  await storage.dispose();
});

test('StorageAdapter saves and retrieves data', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  const walletData = {
    network: 'bxs-testnet',
    currency: 'BXS',
  };

  await storage.set('wallet', walletData);

  const result = await storage.get('wallet');

  assert.deepEqual(result, walletData);

  await storage.dispose();
});

test('StorageAdapter returns fallback for missing keys', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  const result = await storage.get('missing', {
    defaultValue: true,
  });

  assert.deepEqual(result, {
    defaultValue: true,
  });

  await storage.dispose();
});

test('StorageAdapter removes stored values', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  await storage.set('wallet', {
    active: true,
  });

  assert.equal(await storage.remove('wallet'), true);
  assert.equal(await storage.has('wallet'), false);
  assert.equal(await storage.remove('wallet'), false);

  await storage.dispose();
});

test('StorageAdapter rejects invalid keys', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  await assert.rejects(
    storage.set('', 'value'),
    { code: 'INVALID_STORAGE_KEY' }
  );

  await storage.dispose();
});

test('Encryption encrypts and decrypts wallet data', async () => {
  const encryption = new Encryption();

  const password = 'Strong-Test-Password-123!';
  const original = {
    account: 'main',
    network: 'bxs-testnet',
    secret: randomBytes(16).toString('hex'),
  };

  const encrypted = await encryption.encryptObject(
    original,
    password
  );

  const decrypted = await encryption.decryptObject(
    encrypted,
    password
  );

  assert.deepEqual(decrypted, original);
});

test('Encryption rejects an incorrect password', async () => {
  const encryption = new Encryption();

  const encrypted = await encryption.encryptObject(
    { secret: 'wallet-data' },
    'Correct-Password-123!'
  );

  await assert.rejects(
    encryption.decryptObject(
      encrypted,
      'Incorrect-Password-456!'
    )
  );
});

test('WalletBackup creates an encrypted backup', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  const encryption = new Encryption();

  await storage.set('accounts', [
    createMockAccount(),
  ]);

  await storage.set('settings', {
    network: 'bxs-testnet',
  });

  const backupManager = new WalletBackup({
    storage,
    encryption,
  });

  const backup = await backupManager.createBackup({
    password: 'Backup-Password-123!',
  });

  assert.equal(backup.format, 'bx-wallet-backup');
  assert.equal(backup.version, 1);
  assert.ok(backup.encrypted);

  await storage.dispose();
});

test('WalletBackup restores data into empty storage', async () => {
  const sourceStorage = createMemoryStorage();

  await sourceStorage.initialize();

  await sourceStorage.set('accounts', [
    createMockAccount(),
  ]);

  const encryption = new Encryption();

  const sourceBackup = new WalletBackup({
    storage: sourceStorage,
    encryption,
  });

  const backup = await sourceBackup.createBackup({
    password: 'Backup-Password-123!',
    include: ['accounts'],
  });

  const targetStorage = createMemoryStorage();

  await targetStorage.initialize();

  const targetBackup = new WalletBackup({
    storage: targetStorage,
    encryption,
  });

  const result = await targetBackup.restoreBackup(
    backup,
    'Backup-Password-123!'
  );

  assert.equal(result.restored, true);

  assert.deepEqual(
    await targetStorage.get('accounts'),
    [createMockAccount()]
  );

  await sourceStorage.dispose();
  await targetStorage.dispose();
});

test('WalletBackup rejects an incorrect password', async () => {
  const storage = createMemoryStorage();

  await storage.initialize();

  await storage.set('accounts', [
    createMockAccount(),
  ]);

  const encryption = new Encryption();

  const backupManager = new WalletBackup({
    storage,
    encryption,
  });

  const backup = await backupManager.createBackup({
    password: 'Correct-Password-123!',
    include: ['accounts'],
  });

  await assert.rejects(
    backupManager.restoreBackup(
      backup,
      'Wrong-Password-456!'
    )
  );

  await storage.dispose();
});

test('WalletBackup does not overwrite existing data by default', async () => {
  const encryption = new Encryption();

  const sourceStorage = createMemoryStorage();
  await sourceStorage.initialize();

  await sourceStorage.set('accounts', [
    createMockAccount(),
  ]);

  const sourceBackup = new WalletBackup({
    storage: sourceStorage,
    encryption,
  });

  const backup = await sourceBackup.createBackup({
    password: 'Backup-Password-123!',
    include: ['accounts'],
  });

  const targetStorage = createMemoryStorage();
  await targetStorage.initialize();

  await targetStorage.set('accounts', [
    {
      id: 'existing-account',
    },
  ]);

  const targetBackup = new WalletBackup({
    storage: targetStorage,
    encryption,
  });

  await assert.rejects(
    targetBackup.restoreBackup(
      backup,
      'Backup-Password-123!'
    ),
    { code: 'RESTORE_CONFLICT' }
  );

  assert.deepEqual(
    await targetStorage.get('accounts'),
    [{ id: 'existing-account' }]
  );

  await sourceStorage.dispose();
  await targetStorage.dispose();
});

test('SessionManager creates and validates sessions', async () => {
  const manager = new SessionManager({
    timeout: 60_000,
  });

  const session = manager.createSession({
    accountId: 'account-1',
  });

  assert.ok(session.id);
  assert.equal(
    manager.validateSession(session.id),
    true
  );

  manager.destroyAllSessions();
  manager.dispose();
});

test('SessionManager rejects unknown sessions', async () => {
  const manager = new SessionManager();

  assert.equal(
    manager.validateSession('invalid-session-id'),
    false
  );

  manager.dispose();
});

test('AccountManager initializes with empty storage', async () => {
  const records = [];

  const storage = {
    async load() {
      return structuredClone(records);
    },

    async save(accounts) {
      records.splice(
        0,
        records.length,
        ...structuredClone(accounts)
      );
    },
  };

  const manager = new AccountManager({
    storage,
  });

  await manager.initialize();

  assert.deepEqual(
    await manager.listAccounts(),
    []
  );
});

test('AccountManager adds and retrieves an account', async () => {
  const records = [];

  const storage = {
    async load() {
      return structuredClone(records);
    },

    async save(accounts) {
      records.splice(
        0,
        records.length,
        ...structuredClone(accounts)
      );
    },
  };

  const manager = new AccountManager({
    storage,
  });

  await manager.initialize();

  const account = await manager.addAccount({
    id: 'account-1',
    name: 'Main Account',
    address: 'BXS123456789',
  });

  assert.equal(account.id, 'account-1');

  const retrieved = await manager.getAccount('account-1');

  assert.equal(retrieved.name, 'Main Account');
});

test('AccountManager rejects duplicate accounts', async () => {
  const records = [];

  const storage = {
    async load() {
      return structuredClone(records);
    },

    async save(accounts) {
      records.splice(
        0,
        records.length,
        ...structuredClone(accounts)
      );
    },
  };

  const manager = new AccountManager({
    storage,
  });

  await manager.initialize();

  await manager.addAccount({
    id: 'account-1',
    name: 'Main Account',
    address: 'BXS123456789',
  });

  await assert.rejects(
    manager.addAccount({
      id: 'account-2',
      name: 'Second Account',
      address: 'BXS123456789',
    })
  );
});

test('KeyManagement rejects invalid provider', () => {
  assert.throws(
    () => new KeyManagement(),
    { code: 'INVALID_PROVIDER' }
  );
});
