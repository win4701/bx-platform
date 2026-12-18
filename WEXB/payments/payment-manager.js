'use strict';
const crypto = require('node:crypto');
const { PaymentStatus, transitions } = require('./payment-status');
const { createTransaction } = require('./transaction');

class PaymentManager {
  constructor({ storage, events, maxPaymentMinor = 0 } = {}) {
    if (!storage || typeof storage.save !== 'function' || typeof storage.get !== 'function') {
      throw new TypeError('PaymentManager requires storage with save/get methods');
    }
    this.storage = storage;
    this.events = events;
    this.maxPaymentMinor = maxPaymentMinor;
  }

  create(input) {
    const tx = createTransaction(input);
    if (this.maxPaymentMinor > 0 && tx.amountMinor > this.maxPaymentMinor) {
      throw new RangeError('Payment exceeds configured maximum');
    }
    tx.id = crypto.randomUUID();
    tx.status = PaymentStatus.CREATED;
    tx.createdAt = new Date().toISOString();
    this.storage.save(tx);
    this.events?.publish('payment.created', { id: tx.id, status: tx.status });
    return tx;
  }

  transition(id, next, details = {}) {
    const tx = this.storage.get(id);
    if (!tx) throw new Error('Payment not found');
    if (!(transitions[tx.status] || []).includes(next)) {
      throw new Error(`Invalid transition ${tx.status} -> ${next}`);
    }
    if (next === PaymentStatus.SETTLED &&
        (!details.settlementConfirmed || !details.settlementReference)) {
      throw new Error('Trusted settlement confirmation and reference required');
    }

    tx.status = next;
    tx.updatedAt = new Date().toISOString();
    if (next === PaymentStatus.ACCEPTED) {
      if (!details.providerReference) throw new Error('Provider reference required for acceptance');
      tx.providerReference = String(details.providerReference);
    }
    if (next === PaymentStatus.SETTLED) {
      tx.settlementReference = String(details.settlementReference);
    }
    if ([PaymentStatus.FAILED, PaymentStatus.REJECTED].includes(next) && details.reason) {
      tx.failureReason = String(details.reason);
    }

    this.storage.save(tx);
    this.events?.publish('payment.status', { id, status: next });
    return tx;
  }

  get(id) { return this.storage.get(id); }
}

module.exports = { PaymentManager };
