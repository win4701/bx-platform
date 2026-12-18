'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMessage } = require('../core/validator');

test('accepts a valid message', () => {
  assert.equal(validateMessage({ to: 'a@example.com', subject: 'Hi', text: 'Body' }), true);
});

test('requires text or html', () => {
  assert.throws(() => validateMessage({ to: 'a@example.com', subject: 'Hi' }), { code: 'CONTENT_REQUIRED' });
});
