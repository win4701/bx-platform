'use strict';
function validateMessage(message) {
  const errors = [];
  if (!message || typeof message !== 'object') errors.push('message must be an object');
  else {
    if (!message.messageId) errors.push('messageId is required');
    if (!message.messageType) errors.push('messageType is required');
    if (!message.payload || typeof message.payload !== 'object' || Array.isArray(message.payload)) errors.push('payload must be an object');
  }
  return { valid:errors.length===0, errors };
}
module.exports = { validateMessage };
