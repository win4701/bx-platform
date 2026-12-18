'use strict';
class Metrics {
  constructor() { this.counters=new Map(); }
  increment(name, by=1) { if(!Number.isSafeInteger(by)||by<0) throw new TypeError('increment must be a non-negative safe integer'); this.counters.set(name,(this.counters.get(name)||0)+by); }
  get(name) { return this.counters.get(name)||0; }
  snapshot() { return Object.fromEntries(this.counters); }
}
module.exports={Metrics};
