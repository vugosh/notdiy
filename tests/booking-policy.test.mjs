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
test('simple estimates accept optional notes and reject invalid ranges and contact details',()=>{
 const o={price_cents:10000,price_max_cents:12000,notes:'Adjust hinges; screws included.'};
 assert.equal(validOffer(o),true);
 assert.equal(validOffer({price_cents:10000,price_max_cents:12000}),true);
 for(const change of [{price_max_cents:9000},{price_max_cents:NaN},{price_cents:NaN},{price_cents:1000.5},{price_cents:-100},{notes:'x'.repeat(4001)},{notes:'Call (215) 555-1234'},{notes:'Email me@example.com'},{notes:'See https://example.com'}])assert.equal(validOffer({...o,...change}),false);
 assert.equal(validOffer({...o,notes:'Can visit 2026-12-18 at 10:30. Estimate $100–$120.'}),true);
});
