
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  Recovery,
} = require('../recovery');

const VALID_PHRASE = 'valid test recovery phrase';

function createRecovery(options = {}) {
  const {
    isValid = true,
    derivedWallet = {
      publicKey: 'test-public-key',
      address: 'BXS123456789',
    },
    shouldFailDerivation = false,
  } = options;

  const calls = {
    validation: 0,
    derivation: 0,
    clear: 0,
  };

  const mnemonic = {
    async requireValidMnemonic(phrase) {
      calls.validation++;

      return isValid && phrase === VALID_PHRASE;
    },
  };

  const hdWallet = {
    async fromMnemonic(phrase) {
      calls.derivation++;

      if (shouldFailDerivation) {
        throw new Error('HD derivation failed');
      }

      if (phrase !== VALID_PHRASE) {
        throw new Error('Unexpected recovery phrase');
      }

      return derivedWallet;
    },

    async clearRecovery() {
      calls.clear++;
    },
  };

  return {
    recovery: new Recovery({
      mnemonic,
      hdWallet,
    }),
    calls,
  };
}

test('Recovery module exports the expected API', () => {
  assert.equal(typeof Recovery, 'function');
});

test('Recovery restores a wallet from a valid phrase', async () => {
  const expectedWallet = {
    publicKey: 'test-public-key',
    address: 'BXS123456789',
  };

  const { recovery, calls } = createRecovery({
    derivedWallet: expectedWallet,
  });

  const result = await recovery.recover(VALID_PHRASE);

  assert.deepEqual(result, expectedWallet);
  assert.equal(calls.validation, 1);
  assert.equal(calls.derivation, 1);
});

test('Recovery rejects an invalid phrase', async () => {
  const { recovery, calls } = createRecovery({
    isValid: false,
  });

  await assert.rejects(
    recovery.recover('invalid recovery phrase')
  );

  assert.equal(calls.validation, 1);
  assert.equal(calls.derivation, 0);
});

test('Recovery rejects an empty phrase', async () => {
  const { recovery, calls } = createRecovery();

  await assert.rejects(
    recovery.recover('')
  );

  assert.equal(calls.derivation, 0);
});

test('Recovery rejects a missing phrase', async () => {
  const { recovery, calls } = createRecovery();

  await assert.rejects(
    recovery.recover()
  );

  assert.equal(calls.derivation, 0);
});

test('Recovery rejects a phrase containing only spaces', async () => {
  const { recovery, calls } = createRecovery();

  await assert.rejects(
    recovery.recover('     ')
  );

  assert.equal(calls.derivation, 0);
});

test('Recovery does not derive keys when validation fails', async () => {
  const { recovery, calls } = createRecovery({
    isValid: false,
  });

  await assert.rejects(
    recovery.recover('invalid phrase')
  );

  assert.equal(calls.derivation, 0);
});

test('Recovery propagates HD derivation errors', async () => {
  const { recovery, calls } = createRecovery({
    shouldFailDerivation: true,
  });

  await assert.rejects(
    recovery.recover(VALID_PHRASE),
    /derivation failed/i
  );

  assert.equal(calls.validation, 1);
  assert.equal(calls.derivation, 1);
});

test('Recovery rejects invalid derived wallet data', async () => {
  const { recovery } = createRecovery({
    derivedWallet: null,
  });

  await assert.rejects(
    recovery.recover(VALID_PHRASE)
  );
});

test('Recovery rejects derived wallet without an address', async () => {
  const { recovery } = createRecovery({
    derivedWallet: {
      publicKey: 'test-public-key',
    },
  });

  await assert.rejects(
    recovery.recover(VALID_PHRASE)
  );
});

test('Recovery rejects derived wallet without a public key', async () => {
  const { recovery } = createRecovery({
    derivedWallet: {
      address: 'BXS123456789',
    },
  });

  await assert.rejects(
    recovery.recover(VALID_PHRASE)
  );
});

test('Recovery does not expose the recovery phrase in the result', async () => {
  const { recovery } = createRecovery();

  const result = await recovery.recover(VALID_PHRASE);

  assert.equal(
    Object.values(result).includes(VALID_PHRASE),
    false
  );
});

test('Recovery rejects a mnemonic validation error', async () => {
  const recovery = new Recovery({
    mnemonic: {
      async requireValidMnemonic() {
        throw new Error('Mnemonic validation failed');
      },
    },

    hdWallet: {
      async fromMnemonic() {
        throw new Error('Should not be called');
      },
    },
  });

  await assert.rejects(
    recovery.recover(VALID_PHRASE),
    /validation failed/i
  );
});

test('Recovery does not call derivation after validation throws', async () => {
  let derivationCalled = false;

  const recovery = new Recovery({
    mnemonic: {
      async requireValidMnemonic() {
        throw new Error('Invalid mnemonic engine');
      },
    },

    hdWallet: {
      async fromMnemonic() {
        derivationCalled = true;
      },
    },
  });

  await assert.rejects(
    recovery.recover(VALID_PHRASE)
  );

  assert.equal(derivationCalled, false);
});
