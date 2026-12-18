'use strict';
function compareSettlement(internal, external) {
  const fields=['id','amountMinor','currency'];
  const differences=fields.filter(k=>internal?.[k]!==external?.[k]);
  return {matched:differences.length===0,differences};
}
module.exports={compareSettlement};
