'use strict';
class Audit {
  constructor() { this.entries=[]; }
  write(entry) { if(!entry||typeof entry!=='object') throw new TypeError('audit entry required'); const value=Object.freeze({...entry,at:entry.at||new Date().toISOString()}); this.entries.push(value); return {...value}; }
  list() { return this.entries.map(x=>({...x})); }
}
module.exports={Audit};
