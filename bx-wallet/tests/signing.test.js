
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  generateKeyPairSync,
  randomBytes,
} = require('node:crypto');

const {
  Signing,
} = require('../signing');

const {
  TransactionSigner,
} = require('../transactions/transaction-signer');

function createEd25519Keys() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');

  return {
    publicKey,
    privateKey,
  };
}

function createMockSigningProvider(keys) {
  return {
    async sign({ data }) {
      const signature = require('node:crypto').sign(
        null,
        Buffer.from(data),
        keys.privateKey
      );

      return {
        signature: signature.toString('hex'),
        publicKey: keys.publicKey
          .export({
            type: 'spki',
            format: 'der',
          })
          .toString('hex'),
      };
    },

    async verify({ data, signature }) {
      return require('node:crypto').verify(
        null,
        Buffer.from(data),
        keys.publicKey,
        Buffer.from(signature, 'hex')
      );
    },
  };
}

function createMockTransaction() {
  return {
    version: 1,
    network: 'bxs-testnet',
    chainId: 'bxs-testnet',
    type: 'transfer',
    from: 'BXS111111111',
    to: 'BXS222222222',
    nonce: 1,
    fee: '1000',
    memo: '',
    createdAt: new Date().toISOString(),
    asset: 'BXS',
    amount: '500000',
  };
}

test('Signing module exports the expected API', () => {
  assert.equal(typeof Signing, 'function');
});

test('Signing rejects an invalid provider', () => {
  assert.throws(
    () => new Signing(),
    { code: 'INVALID_PROVIDER' }
  );
});

test('Signing signs data successfully', async () => {
  const keys = createEd25519Keys();
  const provider = createMockSigningProvider(keys);

  const signing = new Signing({
    provider,
  });

  const data = Buffer.from('BX Wallet signing test');

  const result = await signing.signBytes({
    keyHandle: 'test-key-handle',
    data,
  });

  assert.ok(result.signature);
  assert.ok(result.publicKey);
});

test('Signing verifies a valid signature', async () => {
  const keys = createEd25519Keys();
  const provider = createMockSigningProvider(keys);

  const signing = new Signing({
    provider,
  });

  const data = Buffer.from('Transaction verification test');

  const signed = await signing.signBytes({
    keyHandle: 'test-key-handle',
    data,
  });

  const valid = await signing.verifyBytes({
    publicKey: signed.publicKey,
    data,
    signature: signed.signature,
  });

  assert.equal(valid, true);
});

test('Signing rejects a modified message', async () => {
  const keys = createEd25519Keys();
  const provider = createMockSigningProvider(keys);

  const signing = new Signing({
    provider,
  });

  const original = Buffer.from('Original message');
  const modified = Buffer.from('Modified message');

  const signed = await signing.signBytes({
    keyHandle: 'test-key-handle',
    data: original,
  });

  const valid = await signing.verifyBytes({
    publicKey: signed.publicKey,
    data: modified,
    signature: signed.signature,
  });

  assert.equal(valid, false);
});

test('Signing rejects a modified signature', async () => {
  const keys = createEd25519Keys();
  const provider = createMockSigningProvider(keys);

  const signing = new Signing({
    provider,
  });

  const data = Buffer.from('Signature integrity test');

  const signed = await signing.signBytes({
    keyHandle: 'test-key-handle',
    data,
  });

  const modifiedSignature =
    signed.signature.slice(0, -2) + '00';

  const valid = await signing.verifyBytes({
    publicKey: signed.publicKey,
    data,
    signature: modifiedSignature,
  });

  assert.equal(valid, false);
});

test('Signing rejects empty signing data', async () => {
  const keys = createEd25519Keys();
  const provider = createMockSigningProvider(keys);

  const signing = new Signing({
    provider,
  });

  await assert.rejects(
    signing.signBytes({
      keyHandle: 'test-key-handle',
      data: Buffer.alloc(0),
    })
  );
});

test('Signing rejects missing key handles', async () => {
  const keys = createEd25519Keys();
  const provider = createMockSigningProvider(keys);

  const signing = new Signing({
    provider,
  });

  await assert.rejects(
    signing.signBytes({
      data: Buffer.from('test'),
    })
  );
});

test('TransactionSigner exports the expected API', () => {
  assert.equal(typeof TransactionSigner, 'function');
});

test('TransactionSigner signs a valid transaction', async () => {
  const keys = createEd25519Keys();

  const signing = {
    async signBytes({ data }) {
      const signature = require('node:crypto').sign(
        null,
        Buffer.from(data),
        keys.privateKey
      );

      return {
        signature: signature.toString('hex'),
        publicKey: keys.publicKey
          .export({
            type: 'spki',
            format: 'der',
          })
          .toString('hex'),
      };
    },

    async verifyBytes({ data, signature }) {
      return require('node:crypto').verify(
        null,
        Buffer.from(data),
        keys.publicKey,
        Buffer.from(signature, 'hex')
      );
    },
  };

  const keyManagement = {
    async getKeyHandle(accountId) {
      assert.equal(accountId, 'account-1');
      return 'test-key-handle';
    },
  };

  const serializer = {
    serialize(transaction) {
      return Buffer.from(JSON.stringify(transaction));
    },
  };

  const transactionValidator = {
    validate(transaction) {
      assert.equal(transaction.type, 'transfer');
      return true;
    },
  };

  const signer = new TransactionSigner({
    signing,
    keyManagement,
    serializer,
    transactionValidator,
  });

  const result = await signer.signTransaction({
    accountId: 'account-1',
    transaction: createMockTransaction(),
  });

  assert.ok(result.signature);
  assert.ok(result.publicKey);
  assert.ok(result.serializedTransaction);
  assert.ok(result.signedAt);
});

test('TransactionSigner rejects an invalid transaction', async () => {
  let signingCalled = false;

  const signer = new TransactionSigner({
    signing: {
      async signBytes() {
        signingCalled = true;
        throw new Error('Signing must not happen');
      },
    },

    keyManagement: {
      async getKeyHandle() {
        return 'test-key-handle';
      },
    },

    serializer: {
      serialize(transaction) {
        return Buffer.from(JSON.stringify(transaction));
      },
    },

    transactionValidator: {
      validate() {
        throw new Error('Invalid transaction');
      },
    },
  });

  await assert.rejects(
    signer.signTransaction({
      accountId: 'account-1',
      transaction: createMockTransaction(),
    })
  );

  assert.equal(signingCalled, false);
});

test('TransactionSigner rejects a missing account ID', async () => {
  const signer = new TransactionSigner({
    signing: {},
    keyManagement: {},
    serializer: {},
    transactionValidator: {},
  });

  await assert.rejects(
    signer.signTransaction({
      transaction: createMockTransaction(),
    })
  );
});

test('TransactionSigner rejects missing serialized transaction data', async () => {
  const signer = new TransactionSigner({
    signing: {
      async signBytes() {
        return {
          signature: 'abcd',
          publicKey: '1234',
        };
      },
    },

    keyManagement: {
      async getKeyHandle() {
        return 'test-key-handle';
      },
    },

    serializer: {
      serialize() {
        return null;
      },
    },

    transactionValidator: {
      validate() {
        return true;
      },
    },
  });

  await assert.rejects(
    signer.signTransaction({
      accountId: 'account-1',
      transaction: createMockTransaction(),
    })
  );
});
