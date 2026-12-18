'use strict';
const { loadConfig } = require('../config/wexb.config');
const { EventBus } = require('./events');
const { NetworkManager } = require('../networks/network-manager');
const { PaymentManager } = require('../payments/payment-manager');
const { PaymentRouter } = require('../payments/payment-router');
const { CurrencyManager } = require('../currencies/currency-manager');
const { ComplianceManager } = require('../compliance/compliance-manager');
const { SettlementManager } = require('../settlement/settlement-manager');
const { SecurityManager } = require('../security/security-manager');
const { StorageManager } = require('../storage/storage-manager');
const { Monitor } = require('../monitoring/monitor');
const { Bridge } = require('./bridge');
class WEXB {
  constructor(options = {}) {
    this.config = { ...loadConfig(options.env || process.env), ...(options.config || {}) };
    this.events = new EventBus();
    this.storage = options.storage || new StorageManager();
    this.security = new SecurityManager(options.security);
    this.compliance = new ComplianceManager(options.compliance);
    this.currencies = new CurrencyManager(options.currencies);
    this.networks = new NetworkManager({ enabledNetworks:this.config.enabledNetworks, adapters:options.adapters });
    this.payments = new PaymentManager({ storage:this.storage, events:this.events, maxPaymentMinor:this.config.maxPaymentMinor });
    this.router = new PaymentRouter(this.networks, this.payments);
    this.settlement = new SettlementManager({ storage:this.storage, events:this.events, payments:this.payments });
    this.monitor = new Monitor({ events:this.events });
    this.bridge = new Bridge(this);
  }
  health() {
    return {
      name: 'WEXB',
      version: '4.2.0',
      status: 'local-engine',
      networks: this.networks.status(),
      storage: this.storage.health(),
      security: { authorizationConfigured: Boolean(this.security.authorize) },
      compliance: { approvalRequired: this.config.requireComplianceApproval !== false },
      settlement: { confirmationRequired: this.config.requireSettlementConfirmation !== false }
    };
  }
}
module.exports = { WEXB };
