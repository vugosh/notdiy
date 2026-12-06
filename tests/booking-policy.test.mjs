import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
const code=ts.transpileModule(await readFile(new URL('../lib/booking-policy.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {contactUnlocked,validOffer}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('contacts stay private for unpaid, pending-refund and refunded bookings',()=>{
 assert.equal(contactUnlocked(null),false);
 for(const status of ['unpaid','refund_pending','refunded'])assert.equal(contactUnlocked({confirmed_at:'2026-01-01',payment_status:status}),false);
 assert.equal(contactUnlocked({confirmed_at:null,payment_status:'paid'}),false);
 assert.equal(contactUnlocked({confirmed_at:'2026-01-01',payment_status:'paid'}),true);
});
test('offers reject expired appointments, invalid prices and incomplete scope',()=>{
 const o={price_cents:10000,price_max_cents:12000,scope:'Adjust the cabinet hinges',materials:'Screws included',exclusions:'No door replacement',appointment_at:new Date(Date.now()+86400000).toISOString(),expires_at:new Date(Date.now()+3600000).toISOString()};
 assert.equal(validOffer(o),true);
 for(const change of [{price_max_cents:9000},{price_max_cents:NaN},{price_cents:NaN},{price_cents:1000.5},{price_cents:-100},{materials:''},{scope:'Fix'},{appointment_at:'2000-01-01'},{expires_at:'2000-01-01'},{expires_at:new Date(Date.now()+172800000).toISOString()}])assert.equal(validOffer({...o,...change}),false);
});
