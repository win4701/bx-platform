'use strict';
const { EventEmitter } = require('node:events');
class EventBus extends EventEmitter {
  publish(name, payload) { this.emit(name, Object.freeze({ ...payload })); }
}
module.exports = { EventBus };
