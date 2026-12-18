'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMailer } = require('../core/mailer');

test('sends a valid message through injected transport', async () => {
  let sent;
  const mailer = createMailer({ config: { enabled: true }, transport: { async send(m) { sent = m; return { id: 'mock-1' }; } } });
  const result = await mailer.send({ to: 'a@example.com', subject: 'Hello', text: 'Hi' });
  assert.equal(result.id, 'mock-1');
  assert.equal(sent.to, 'a@example.com');
});

test('rejects invalid recipient', async () => {
  const mailer = createMailer({ config: { enabled: true }, transport: { async send() {} } });
  await assert.rejects(() => mailer.send({ to: 'bad', subject: 'Hello', text: 'Hi' }), { code: 'INVALID_ADDRESS' });
});

test('does not send when disabled', async () => {
  const mailer = createMailer({ config: { enabled: false }, transport: { async send() {} } });
  await assert.rejects(() => mailer.send({ to: 'a@example.com', subject: 'Hello', text: 'Hi' }), { code: 'MAILER_DISABLED' });
});
