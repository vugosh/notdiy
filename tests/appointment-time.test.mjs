import {test} from 'node:test';import assert from 'node:assert/strict';import ts from 'typescript';import {readFile} from 'node:fs/promises';
const code=ts.transpileModule(await readFile(new URL('../lib/appointment-time.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {offerTimes,futureLocalTime}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const now=Date.parse('2026-12-15T00:00:00Z');
test('missing and invalid mobile dates produce helpful validation, never a RangeError',()=>{
 for(const value of ['','not-a-date','2026-99-99T10:00'])assert.throws(()=>futureLocalTime(value,'appointment time',now),e=>e instanceof Error&&!(e instanceof RangeError)&&e.message==='Choose a valid appointment time.');
});
test('appointment and expiry must be future dates, with expiry before the visit',()=>{
 assert.throws(()=>offerTimes('2026-12-14T10:00','2026-12-13T10:00',now),/future appointment/);
 assert.throws(()=>offerTimes('2026-12-17T10:00','2026-12-18T10:00',now),/expire before/);
 const r=offerTimes('2026-12-17T10:00','2026-12-16T18:00',now);assert.ok(Date.parse(r.expires_at)<Date.parse(r.appointment_at));assert.ok(r.appointment_at.endsWith('Z'));
});
