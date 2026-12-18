'use strict';

const { PaymentStatus } = require('../payments/payment-status');

class Bridge {
  constructor(system) {
    if (!system) throw new TypeError('WEXB system required');
    this.system = system;
  }

  async submitPayment(input) {
    this.system.security.assertAllowed('payment:create', input.actor || 'system');
    const payment = this.system.payments.create(input);

    const compliance = await this.system.compliance.check(
      payment,
      input.complianceContext || {}
    );

    if (!compliance.approved) {
      this.system.payments.transition(payment.id, PaymentStatus.REJECTED, {
        reason: compliance.reason || 'Compliance rejected'
      });
      return this.system.payments.get(payment.id);
    }

    this.system.payments.transition(payment.id, PaymentStatus.COMPLIANCE_APPROVED);
    await this.system.router.route(this.system.payments.get(payment.id));
    return this.system.payments.get(payment.id);
  }
}

module.exports = { Bridge };
