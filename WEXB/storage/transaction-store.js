'use strict';
class TransactionStore {
  constructor(storage) { if(!storage) throw new TypeError('storage manager required'); this.storage=storage; }
  save(transaction) { return this.storage.save(transaction); }
  get(id) { return this.storage.get(id); }
  all() { return this.storage.list(); }
}
module.exports={TransactionStore};
