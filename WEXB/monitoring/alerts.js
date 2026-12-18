'use strict';
class Alerts {
  constructor() { this.items=[]; }
  raise(level,message) { if(!['INFO','WARNING','CRITICAL'].includes(level)) throw new TypeError('invalid alert level'); const alert={id:this.items.length+1,level,message:String(message),at:new Date().toISOString()}; this.items.push(alert); return {...alert}; }
  list() { return this.items.map(x=>({...x})); }
}
module.exports={Alerts};
