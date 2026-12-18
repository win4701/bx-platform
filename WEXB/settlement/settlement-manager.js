'use strict';

const { PaymentStatus } = require('../payments/payment-status');

class SettlementManager {
  constructor({ storage, events, payments } = {}) {
    this.storage = storage;
    this.events = events;
    this.payments = payments || null;
  }

  confirm(paymentId, confirmation) {
    if (!confirmation || confirmation.trusted !== true || !confirmation.reference) {
      throw new Error('Trusted settlement confirmation required');
    }
    const payment = this.storage.get(paymentId);
    if (!payment) throw new Error('Payment not found');
    if (payment.status !== PaymentStatus.SETTLEMENT_PENDING) {
      throw new Error('Payment is not pending settlement');
    }

    let settled;
    if (this.payments) {
      settled = this.payments.transition(paymentId, PaymentStatus.SETTLED, {
        settlementConfirmed: true,
        settlementReference: String(confirmation.reference)
      });
    } else {
      payment.status = PaymentStatus.SETTLED;
      payment.settlementReference = String(confirmation.reference);
      payment.updatedAt = new Date().toISOString();
      this.storage.save(payment);
      settled = payment;
    }
    this.events?.publish('settlement.confirmed', {
      paymentId,
      reference: settled.settlementReference
    });
    return settled;
  }
}

module.exports = { SettlementManager };
