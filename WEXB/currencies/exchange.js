'use strict';
function convertMinor(amountMinor, rate, sourceMinorUnit, targetMinorUnit) {
  if(!Number.isSafeInteger(amountMinor)||amountMinor<0) throw new TypeError('amountMinor must be a non-negative safe integer');
  if(typeof rate!=='number'||!Number.isFinite(rate)||rate<=0) throw new TypeError('rate must be positive and finite');
  if(!Number.isInteger(sourceMinorUnit)||!Number.isInteger(targetMinorUnit)) throw new TypeError('minor units must be integers');
  const value=amountMinor*rate*(10**(targetMinorUnit-sourceMinorUnit));
  if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER) throw new RangeError('Converted amount exceeds safe range');
  return Math.round(value);
}
module.exports={convertMinor};
