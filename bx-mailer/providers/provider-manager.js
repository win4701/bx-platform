'use strict';

const { MailerError } = require('../core/errors');

class ProviderManager {
  constructor() { this.providers = new Map(); this.active = null; }
  register(name, provider) {
    if (!name || !provider || typeof provider.send !== 'function') {
      throw new MailerError('Provider must have a name and send(message)', 'INVALID_PROVIDER');
    }
    this.providers.set(name, provider);
    if (!this.active) this.active = name;
    return this;
  }
  use(name) {
    if (!this.providers.has(name)) throw new MailerError(`Unknown provider: ${name}`, 'PROVIDER_NOT_FOUND');
    this.active = name;
    return this;
  }
  getActive() { return this.active ? this.providers.get(this.active) : null; }
}
module.exports = { ProviderManager };
