'use strict';

function normalizeMessage(message, defaults = {}) {
  return {
    from: message.from || defaults.from || undefined,
    to: Array.isArray(message.to) ? [...message.to] : message.to,
    cc: message.cc,
    bcc: message.bcc,
    replyTo: message.replyTo,
    subject: message.subject.trim(),
    text: message.text,
    html: message.html,
    headers: message.headers ? { ...message.headers } : undefined,
    attachments: message.attachments ? [...message.attachments] : undefined
  };
}
module.exports = { normalizeMessage };
