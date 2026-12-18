'use strict';

const { validateMessage } = require('./validator');
const { normalizeMessage } = require('./message');
const { MailerError } = require('./errors');

class Mailer {
  constructor(options = {}) {
    this.config = options.config || {};
    this.transport = options.transport || null;
  }

  setTransport(transport) {
    if (!transport || typeof transport.send !== 'function') {
      throw new MailerError('Transport must implement send(message)', 'INVALID_TRANSPORT');
    }
    this.transport = transport;
    return this;
  }

  async send(input) {
    if (this.config.enabled === false) {
      throw new MailerError('Mailer is disabled', 'MAILER_DISABLED');
    }
    if (!this.transport || typeof this.transport.send !== 'function') {
      throw new MailerError('No mail transport configured', 'TRANSPORT_NOT_CONFIGURED');
    }
    validateMessage(input, this.config);
    const message = normalizeMessage(input, this.config);
    try {
      return await this.transport.send(message);
    } catch (error) {
      throw new MailerError('Email provider failed to send message', 'DELIVERY_FAILED', {
        cause: error && error.message ? error.message : String(error)
      });
    }
  }

  health() {
    return {
      version: '4.2.0',
      enabled: this.config.enabled !== false,
      transportConfigured: Boolean(this.transport && typeof this.transport.send === 'function')
    };
  }
}

function createMailer(options) {
  return new Mailer(options);
}

module.exports = { Mailer, createMailer };
