'use strict';

module.exports = Object.freeze({
  version: '4.2.0',
  enabled: process.env.BX_MAILER_ENABLED === 'true',
  from: process.env.BX_MAILER_FROM || '',
  defaultLocale: process.env.BX_MAILER_LOCALE || 'en',
  maxRecipients: 50,
  maxSubjectLength: 200,
  queue: Object.freeze({ enabled: false, maxSize: 1000 })
});
