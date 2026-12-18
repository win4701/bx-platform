'use strict';
class RateBook {
  constructor() { this.rates=new Map(); }
  set(base, quote, rate, source, observedAt=new Date().toISOString()) {
    if(typeof rate!=='number'||!Number.isFinite(rate)||rate<=0) throw new TypeError('rate must be positive and finite');
    if(!source) throw new TypeError('rate source is required');
    const key=`${String(base).toUpperCase()}/${String(quote).toUpperCase()}`;
    const item=Object.freeze({base:String(base).toUpperCase(),quote:String(quote).toUpperCase(),rate,source:String(source),observedAt});
    this.rates.set(key,item); return {...item};
  }
  get(base,quote) { const v=this.rates.get(`${String(base).toUpperCase()}/${String(quote).toUpperCase()}`); return v?{...v}:null; }
}
module.exports={RateBook};
