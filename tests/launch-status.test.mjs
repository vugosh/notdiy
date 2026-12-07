import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';
const source=await readFile(new URL('../lib/launch-status.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {bookingsOpen,marketplaceActionOpen}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('production cannot open bookings with disabled fees or sandbox/mixed keys',()=>{
 const env={VERCEL_ENV:'production',BOOKING_FEES_ENABLED:'true',STRIPE_SECRET_KEY:'sk_live_example',NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:'pk_live_example',STRIPE_WEBHOOK_SECRET:'whsec_example'};
 assert.equal(bookingsOpen(env),true);
 for(const change of [{BOOKING_FEES_ENABLED:'false'},{STRIPE_SECRET_KEY:'sk_test_example'},{NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:'pk_test_example'},{STRIPE_SECRET_KEY:''},{STRIPE_WEBHOOK_SECRET:''}])assert.equal(bookingsOpen({...env,...change}),false);
});
test('sandbox bookings require an explicit flag in preview',()=>{
 assert.equal(bookingsOpen({VERCEL_ENV:'preview',BOOKING_FEES_ENABLED:'true'}),true);
 assert.equal(bookingsOpen({VERCEL_ENV:'preview',BOOKING_FEES_ENABLED:'false'}),false);
});

test('customers can post and track with Stripe unavailable while fee actions remain closed',()=>{
 const env={VERCEL_ENV:'production',BOOKING_FEES_ENABLED:'false',STRIPE_SECRET_KEY:'sk_test_example'};
 for(const action of ['create_request','track','billing']) assert.equal(marketplaceActionOpen(action,env),true);
 for(const action of ['select','offer','setup_card','payment_recovery']) assert.equal(marketplaceActionOpen(action,env),false);
 const live={VERCEL_ENV:'production',BOOKING_FEES_ENABLED:'true',STRIPE_SECRET_KEY:'sk_live_example',NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:'pk_live_example',STRIPE_WEBHOOK_SECRET:'whsec_example'};
 assert.equal(marketplaceActionOpen('select',live),true);
});

test('restricted live credentials can open bookings when all production settings are ready',()=>{
 assert.equal(bookingsOpen({VERCEL_ENV:'production',BOOKING_FEES_ENABLED:'true',STRIPE_SECRET_KEY:'rk_live_example',NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:'pk_live_example',STRIPE_WEBHOOK_SECRET:'whsec_example'}),true);
});
