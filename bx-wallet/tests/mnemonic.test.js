
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  Mnemonic,
} = require('../mnemonic');

const {
  Recovery,
} = require('../recovery');

test('Mnemonic module exports the expected API', () => {
  assert.equal(typeof Mnemonic, 'function');

  const mnemonic = new Mnemonic();

  assert.equal(
    typeof mnemonic.generate,
    'function'
  );

  assert.equal(
    typeof mnemonic.validate,
    'function'
  );
});

test('Mnemonic generates a valid recovery phrase', async () => {
  const mnemonic = new Mnemonic();

  const phrase = await mnemonic.generate();

  assert.equal(typeof phrase, 'string');
  assert.ok(phrase.trim().length > 0);

  assert.equal(
    await mnemonic.validate(phrase),
    true
  );
});

test('Mnemonic generates different phrases', async () => {
  const mnemonic = new Mnemonic();

  const first = await mnemonic.generate();
  const second = await mnemonic.generate();

  assert.notEqual(first, second);
});

test('Mnemonic rejects an empty phrase', async () => {
  const mnemonic = new Mnemonic();

  assert.equal(
    await mnemonic.validate(''),
    false
  );

  assert.equal(
    await mnemonic.validate('   '),
    false
  );
});

test('Mnemonic rejects malformed phrases', async () => {
  const mnemonic = new Mnemonic();

  const invalidPhrases = [
    'invalid phrase',
    'one two three',
    'this is not a valid recovery phrase',
    'word1 word2 word3 word4',
  ];

  for (const phrase of invalidPhrases) {
    assert.equal(
      await mnemonic.validate(phrase),
      false,
      `Expected phrase to be invalid: ${phrase}`
    );
  }
});

test('Mnemonic validates a generated phrase after normalization', async () => {
  const mnemonic = new Mnemonic();

  const phrase = await mnemonic.generate();

  const normalized = phrase
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

  assert.equal(
    await mnemonic.validate(normalized),
    true
  );
});

test('Mnemonic rejects phrases with unsupported word counts', async () => {
  const mnemonic = new Mnemonic();

  const invalidPhrase = 'abandon '.repeat(10).trim();

  assert.equal(
    await mnemonic.validate(invalidPhrase),
    false
  );
});

test('Recovery module exports the expected API', () => {
  assert.equal(typeof Recovery, 'function');
});

test('Recovery rejects an invalid mnemonic', async () => {
  const recovery = new Recovery({
    mnemonic: {
      requireValidMnemonic: async () => false,
    },
    hdWallet: {
      fromMnemonic: async () => {
        throw new Error('Should not be called');
      },
    },
  });

  await assert.rejects(
    recovery.recover('invalid phrase'),
    /mnemonic|phrase|invalid/i
  );
});

test('Recovery does not derive keys from an invalid phrase', async () => {
  let derivationCalled = false;

  const recovery = new Recovery({
    mnemonic: {
      requireValidMnemonic: async () => false,
    },
    hdWallet: {
      fromMnemonic: async () => {
        derivationCalled = true;
      },
    },
  });

  await assert.rejects(
    recovery.recover('invalid phrase')
  );

  assert.equal(derivationCalled, false);
});

test('Recovery derives a wallet from a valid phrase', async () => {
  const expectedWallet = {
    publicKey: 'test-public-key',
    address: 'BXS123456789',
  };

  let receivedPhrase = null;

  const recovery = new Recovery({
    mnemonic: {
      requireValidMnemonic: async phrase => {
        return phrase === 'valid test recovery phrase';
      },
    },
    hdWallet: {
      fromMnemonic: async phrase => {
        receivedPhrase = phrase;
        return expectedWallet;
      },
    },
  });

  const result = await recovery.recover(
    'valid test recovery phrase'
  );

  assert.equal(
    receivedPhrase,
    'valid test recovery phrase'
  );

  assert.deepEqual(result, expectedWallet);
});

test('Recovery rejects an empty phrase', async () => {
  const recovery = new Recovery({
    mnemonic: {
      requireValidMnemonic: async () => false,
    },
    hdWallet: {
      fromMnemonic: async () => {
        throw new Error('Should not be called');
      },
    },
  });

  await assert.rejects(
    recovery.recover('')
  );
});
