'use strict';
const { createMessage } = require('./iso20022');
const { validateMessage } = require('./message-validator');
class MessageManager {
  build(type, payload) { const message = createMessage(type, payload); const result = validateMessage(message); if (!result.valid) throw new Error(result.errors.join('; ')); return message; }
}
module.exports = { MessageManager };
