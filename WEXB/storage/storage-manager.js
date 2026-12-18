'use strict';
class StorageManager {
  constructor() { this.records=new Map(); }
  save(record) { if(!record||!record.id) throw new TypeError('record id required'); this.records.set(record.id,structuredClone(record)); return this.get(record.id); }
  get(id) { const value=this.records.get(id); return value?structuredClone(value):null; }
  list() { return [...this.records.values()].map(x=>structuredClone(x)); }
  health() { return {ok:true,kind:'in-memory',durable:false,records:this.records.size}; }
}
module.exports={StorageManager};
