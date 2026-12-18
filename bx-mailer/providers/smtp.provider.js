'use strict';

// Adapter contract only: inject a configured SMTP client from the host application.
function createSmtpProvider(client) {
  if (!client || typeof client.sendMail !== 'function') {
    throw new TypeError('SMTP client must implement sendMail(options)');
  }
  return {
    async send(message) {
      return client.sendMail({
        from: message.from,
        to: message.to,
        cc: message.cc,
        bcc: message.bcc,
        replyTo: message.replyTo,
        subject: message.subject,
        text: message.text,
        html: message.html,
        headers: message.headers,
        attachments: message.attachments
      });
    }
  };
}
module.exports = { createSmtpProvider };
