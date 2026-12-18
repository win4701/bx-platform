'use strict';
const crypto = require('node:crypto');
function createMessage(messageType, payload) {
  if (typeof messageType !== 'string' || !/^[a-z]{4}\.\d{3}\.\d{3}\.\d{2}$/.test(messageType)) throw new TypeError('Invalid ISO 20022 message identifier');
  return { messageId:crypto.randomUUID(), messageType, createdAt:new Date().toISOString(), payload:structuredClone(payload), validationStatus:'LOCAL_ONLY' };
}
module.exports = { createMessage };
