'use strict';
function normalizeCurrency(code) { const value=String(code||'').trim().toUpperCase(); if(!/^[A-Z]{3}$/.test(value)) throw new TypeError('Invalid currency code'); return value; }
function redact(value) { return String(value||'').replace(/.(?=.{4})/g,'*'); }
module.exports={normalizeCurrency,redact};
