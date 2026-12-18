'use strict';

function loadConfig(env = process.env) {
  const maxPaymentMinor = Number(env.WEXB_MAX_PAYMENT_MINOR || 0);
  if (!Number.isSafeInteger(maxPaymentMinor) || maxPaymentMinor < 0) {
    throw new TypeError('WEXB_MAX_PAYMENT_MINOR must be a non-negative safe integer');
  }

  return Object.freeze({
    version: '4.2.0',
    environment: env.WEXB_ENV || 'development',
    enabledNetworks: (env.WEXB_ENABLED_NETWORKS || '')
      .split(',').map(value => value.trim().toUpperCase()).filter(Boolean),
    maxPaymentMinor,
    requireComplianceApproval: true,
    requireSettlementConfirmation: true
  });
}

module.exports = { loadConfig };
