import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
const code=ts.transpileModule(await readFile(new URL('../lib/payment-mode.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {paymentMode,assertPaymentMode}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('production partition stays live even when a sandbox key is configured',()=>{
 assert.equal(paymentMode({VERCEL_ENV:'production',STRIPE_SECRET_KEY:'sk_test_example'}),'live');
 assert.throws(()=>assertPaymentMode(false,{VERCEL_ENV:'production'}),/mismatch/);
 assert.doesNotThrow(()=>assertPaymentMode(true,{VERCEL_ENV:'production'}));
 assert.equal(paymentMode({VERCEL_ENV:'preview',STRIPE_SECRET_KEY:'sk_live_example'}),'test');
 assert.throws(()=>assertPaymentMode(true,{VERCEL_ENV:'preview'}),/mismatch/);
});
