'use strict';
class MailerError extends Error {
  constructor(message, code = 'MAILER_ERROR', details) {
    super(message);
    this.name = 'MailerError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}
module.exports = { MailerError };
