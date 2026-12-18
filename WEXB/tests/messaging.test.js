'use strict';
const test=require('node:test'); const assert=require('node:assert/strict'); const {MessageManager}=require('../messaging/message-manager');
test('builds internal ISO 20022 style message envelope',()=>{ const m=new MessageManager().build('pacs.008.001.08',{amount:100}); assert.equal(m.validationStatus,'LOCAL_ONLY'); });
