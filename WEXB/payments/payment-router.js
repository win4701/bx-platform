'use strict';

const { PaymentStatus } = require('./payment-status');

class PaymentRouter {
  constructor(networkManager, paymentManager) {
    this.networkManager = networkManager;
    this.paymentManager = paymentManager;
  }

  async route(payment) {
    if (!payment || !payment.id) throw new TypeError('Payment with id is required');
    if (!payment.provider) throw new Error('Payment provider is required for routing');

    const current = this.paymentManager.get(payment.id);
    if (!current || current.status !== PaymentStatus.COMPLIANCE_APPROVED) {
      throw new Error('Payment must be compliance-approved before routing');
    }

    this.paymentManager.transition(payment.id, PaymentStatus.SUBMITTED);
    try {
      const adapter = this.networkManager.get(payment.provider);
      const response = await adapter.send(this.paymentManager.get(payment.id));

      // A transport response is not proof of acceptance unless it explicitly
      // confirms acceptance and supplies a provider-side reference.
      if (!response || response.accepted !== true || !response.providerReference) {
        throw new Error('Provider response must confirm acceptance and include providerReference');
      }

      this.paymentManager.transition(payment.id, PaymentStatus.ACCEPTED, {
        providerReference: String(response.providerReference)
      });
      this.paymentManager.transition(payment.id, PaymentStatus.SETTLEMENT_PENDING);
      return {
        paymentId: payment.id,
        provider: payment.provider,
        providerReference: String(response.providerReference),
        response
      };
    } catch (error) {
      const latest = this.paymentManager.get(payment.id);
      if (latest && [PaymentStatus.SUBMITTED, PaymentStatus.ACCEPTED].includes(latest.status)) {
        this.paymentManager.transition(payment.id, PaymentStatus.FAILED, {
          reason: error.message || 'Provider routing failed'
        });
      }
      throw error;
    }
  }
}

module.exports = { PaymentRouter };
