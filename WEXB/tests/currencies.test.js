'use strict';
const test=require('node:test'); const assert=require('node:assert/strict'); const {CurrencyManager}=require('../currencies/currency-manager'); const {convertMinor}=require('../currencies/exchange');
test('currency registry resolves supported metadata',()=>assert.equal(new CurrencyManager().get('EUR').minorUnit,2));
test('currency conversion uses explicit rate and minor units',()=>assert.equal(convertMinor(100,1.2,2,2),120));
