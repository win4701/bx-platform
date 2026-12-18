'use strict';

const { createMailer, Mailer } = require('./core/mailer');
const { validateMessage } = require('./core/validator');
const { createSmtpProvider } = require('./providers/smtp.provider');
const { TemplateManager } = require('./templates/template-manager');
const { QueueManager } = require('./queue/queue-manager');
const config = require('./config/mailer.config');

module.exports = {
  VERSION: '4.2.0',
  createMailer,
  Mailer,
  validateMessage,
  createSmtpProvider,
  TemplateManager,
  QueueManager,
  config
};
