'use strict';

const { MailerError } = require('../core/errors');

class QueueManager {
  constructor(options = {}) {
    this.maxSize = options.maxSize || 1000;
    this.items = [];
  }
  enqueue(message) {
    if (this.items.length >= this.maxSize) throw new MailerError('Mail queue is full', 'QUEUE_FULL');
    const job = { id: `${Date.now()}-${this.items.length + 1}`, message, status: 'pending', createdAt: new Date().toISOString() };
    this.items.push(job);
    return { ...job };
  }
  dequeue() {
    const job = this.items.shift();
    return job ? { ...job, status: 'processing' } : null;
  }
  size() { return this.items.length; }
  clear() { this.items.length = 0; }
}
module.exports = { QueueManager };
