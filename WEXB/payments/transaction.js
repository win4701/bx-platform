'use strict';
function createTransaction(input={}) {
  if(!Number.isSafeInteger(input.amountMinor)||input.amountMinor<=0) throw new TypeError('amountMinor must be a positive safe integer');
  const currency=String(input.currency||'').toUpperCase();
  if(!/^[A-Z]{3}$/.test(currency)) throw new TypeError('currency must be a three-letter code');
  if(!input.debtor||!input.creditor) throw new TypeError('debtor and creditor are required');
  return {amountMinor:input.amountMinor,currency,debtor:String(input.debtor),creditor:String(input.creditor),provider:input.provider?String(input.provider).toUpperCase():null};
}
module.exports={createTransaction};
