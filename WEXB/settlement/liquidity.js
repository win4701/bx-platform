'use strict';
class LiquidityBook {
  constructor() { this.balances=new Map(); }
  set(currency, amountMinor) { if(!Number.isSafeInteger(amountMinor)||amountMinor<0) throw new TypeError('amountMinor must be non-negative integer'); this.balances.set(String(currency).toUpperCase(),amountMinor); }
  get(currency) { return this.balances.get(String(currency).toUpperCase())||0; }
  has(currency, amountMinor) { return Number.isSafeInteger(amountMinor)&&amountMinor>=0&&this.get(currency)>=amountMinor; }
}
module.exports={LiquidityBook};
