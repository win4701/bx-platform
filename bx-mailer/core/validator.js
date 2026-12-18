'use strict';

const { MailerError } = require('./errors');

function validateAddress(value, field) {
  if (typeof value !== 'string' || value.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new MailerError(`Invalid email address in ${field}`, 'INVALID_ADDRESS', { field });
  }
}

function validateMessage(message, options = {}) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new MailerError('Message must be an object', 'INVALID_MESSAGE');
  }
  const recipients = Array.isArray(message.to) ? message.to : [message.to];
  if (!recipients.length || recipients.some(x => !x)) {
    throw new MailerError('At least one recipient is required', 'RECIPIENT_REQUIRED');
  }
  const max = options.maxRecipients || 50;
  if (recipients.length > max) {
    throw new MailerError('Recipient limit exceeded', 'RECIPIENT_LIMIT');
  }
  recipients.forEach((address, i) => validateAddress(address, `to[${i}]`));
  for (const field of ['cc', 'bcc']) {
    if (message[field] !== undefined) {
      const values = Array.isArray(message[field]) ? message[field] : [message[field]];
      if (values.length > max) throw new MailerError(`${field} limit exceeded`, 'RECIPIENT_LIMIT');
      values.forEach((address, i) => validateAddress(address, `${field}[${i}]`));
    }
  }
  if (typeof message.subject !== 'string' || !message.subject.trim() ||
      message.subject.length > (options.maxSubjectLength || 200)) {
    throw new MailerError('Invalid subject', 'INVALID_SUBJECT');
  }
  if (message.text === undefined && message.html === undefined) {
    throw new MailerError('Message must include text or html content', 'CONTENT_REQUIRED');
  }
  for (const field of ['text', 'html']) {
    if (message[field] !== undefined && typeof message[field] !== 'string') {
      throw new MailerError(`${field} must be a string`, 'INVALID_CONTENT');
    }
  }
  return true;
}

module.exports = { validateMessage };
