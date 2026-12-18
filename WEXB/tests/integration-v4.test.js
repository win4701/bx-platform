'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSystem } = require('../');

const complianceContext = {
  kycVerified: true,
  amlCleared: true,
  sanctionsCleared: true
};
const allow = { authorize: () => true };

test('V4.2 completes local payment lifecycle only with explicit provider acceptance', async () => {
  const w = createSystem({
    env: { WEXB_ENABLED_NETWORKS: 'SWIFT' },
    security: allow,
    adapters: {
      SWIFT: {
        status: () => ({ configured: true, connected: true, transport: 'test-double' }),
        send: async () => ({ accepted: true, providerReference: 'provider-123' })
      }
    }
  });
  const payment = await w.bridge.submitPayment({
    amountMinor: 2500, currency: 'USD', debtor: 'debtor-1',
    creditor: 'creditor-1', provider: 'SWIFT', complianceContext
  });
  assert.equal(payment.status, 'SETTLEMENT_PENDING');
  assert.equal(payment.providerReference, 'provider-123');
  const settled = w.settlement.confirm(payment.id, {
    trusted: true, reference: 'settlement-456'
  });
  assert.equal(settled.status, 'SETTLED');
  assert.equal(settled.settlementReference, 'settlement-456');
});

test('routing failure is recorded as FAILED', async () => {
  const w = createSystem({
    env: { WEXB_ENABLED_NETWORKS: 'CIPS' },
    security: allow,
    adapters: {
      CIPS: {
        status: () => ({ configured: true, connected: true, transport: 'test-double' }),
        send: async () => { throw new Error('provider unavailable'); }
      }
    }
  });
  const created = w.payments.create({
    amountMinor: 100, currency: 'EUR', debtor: 'a', creditor: 'b', provider: 'CIPS'
  });
  w.payments.transition(created.id, 'COMPLIANCE_APPROVED');
  await assert.rejects(() => w.router.route(w.payments.get(created.id)), /provider unavailable/);
  assert.equal(w.payments.get(created.id).status, 'FAILED');
});

test('security denies by default and health reports V4.2.0', () => {
  const w = createSystem({ env: {} });
  assert.throws(() => w.security.assertAllowed('payment:create', 'test'), /Access denied/);
  assert.equal(w.health().version, '4.2.0');
});
