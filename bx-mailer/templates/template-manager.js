'use strict';

const { MailerError } = require('../core/errors');

class TemplateManager {
  constructor() { this.templates = new Map(); }
  register(name, template) {
    if (!name || !template || typeof template !== 'object') {
      throw new MailerError('Invalid template registration', 'INVALID_TEMPLATE');
    }
    this.templates.set(name, { ...template });
    return this;
  }
  render(name, variables = {}) {
    const template = this.templates.get(name);
    if (!template) throw new MailerError(`Template not found: ${name}`, 'TEMPLATE_NOT_FOUND');
    const renderPart = value => typeof value === 'string'
      ? value.replace(/{{\\s*([a-zA-Z0-9_.]+)\\s*}}/g, (_, key) => {
          const result = key.split('.').reduce((obj, part) => obj == null ? undefined : obj[part], variables);
          return result == null ? '' : String(result);
        })
      : undefined;
    return { subject: renderPart(template.subject || ''), text: renderPart(template.text), html: renderPart(template.html) };
  }
}
module.exports = { TemplateManager };
