import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
const code=ts.transpileModule(await readFile(new URL('../lib/public-repairs.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {isOpenPublicRepair,publicRepair}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('public feed excludes unavailable repairs, full offers and test posts',()=>{
 const job={title:'Fix cabinet hinge',description:'Loose hinge'};
 assert.equal(isOpenPublicRepair(job,new Set(),'a',0),true);
 for(const state of ['completed','cancelled','closed','archived','in_progress','dispute','waiting_customer_confirmation'])assert.equal(isOpenPublicRepair({...job,job_status:state},new Set(),'a',0),false);
 assert.equal(isOpenPublicRepair(job,new Set(['a']),'a',0),false);
 assert.equal(isOpenPublicRepair(job,new Set(),'a',3),false);
 assert.equal(isOpenPublicRepair({...job,title:'TEST ONLY — cabinet'},new Set(),'a',0),false);
});
test('public repair projection omits contact credentials and precise location',()=>{
 const repair=publicRepair({id:'a',title:'Cabinet repair',description:'Email owner@example.com or call 215-555-1234. https://example.com/private',zip:'19128',created_at:'2026-12-13T12:00:00Z',media_urls:['javascript:alert(1)','https://example.com/photo.jpg'],email:'private@example.com',address:'123 Private Street',phone:'215-555-1234',tracking_number:'secret',request_code:'1234',lat:40,lng:-75});
 assert.deepEqual(Object.keys(repair),['id','title','description','zip','created_at','media_urls']);
 assert.ok(!repair.description.includes('owner@example.com'));assert.ok(!repair.description.includes('215-555-1234'));assert.ok(!repair.description.includes('https://'));
 assert.deepEqual(repair.media_urls,['https://example.com/photo.jpg']);
});
