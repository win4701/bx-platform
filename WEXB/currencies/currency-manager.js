'use strict';
const defaults=require('../config/currencies.config');
class CurrencyManager {
  constructor(definitions=defaults) { this.items=new Map(Object.entries(definitions||{}).map(([k,v])=>[k.toUpperCase(),{...v}])); }
  get(code) { const value=this.items.get(String(code||'').toUpperCase()); return value?{...value}:null; }
  list() { return [...this.items.values()].map(x=>({...x})); }
}
module.exports={CurrencyManager};
