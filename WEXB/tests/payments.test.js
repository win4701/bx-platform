'use strict';
const test=require('node:test'); const assert=require('node:assert/strict'); const {createSystem}=require('../');
test('payment amount validation rejects invalid values',()=>{ const w=createSystem({env:{}}); assert.throws(()=>w.payments.create({amountMinor:0,currency:'USD',debtor:'a',creditor:'b'})); });
test('settlement requires trusted reference',()=>{ const w=createSystem({env:{}}); const p=w.payments.create({amountMinor:100,currency:'USD',debtor:'a',creditor:'b'}); w.payments.transition(p.id,'COMPLIANCE_APPROVED'); w.payments.transition(p.id,'SUBMITTED'); w.payments.transition(p.id,'ACCEPTED',{providerReference:'test-provider-ref'}); w.payments.transition(p.id,'SETTLEMENT_PENDING'); assert.throws(()=>w.payments.transition(p.id,'SETTLED'),/Trusted settlement/); });
