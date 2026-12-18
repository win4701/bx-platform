'use strict';
const test=require('node:test'); const assert=require('node:assert/strict'); const {createSystem}=require('../');
test('creates WEXB system and reports disabled provider connectors',()=>{ const w=createSystem({env:{}}); const h=w.health(); assert.equal(h.name,'WEXB'); assert.equal(h.version,'4.2.0'); assert.ok(h.networks.every(n=>!n.enabled)); });
