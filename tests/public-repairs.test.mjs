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

// Exercise the route itself with a small in-memory database adapter. This checks
// pagination across unavailable rows without inserting fake production requests.
let fixture={requests:[],nd_bookings:[],offers:[],nd_offers:[]};
class Query {
 constructor(table){this.rows=[...fixture[table]];this.columns=null;this.orders=[];this.cap=Infinity;}
 select(columns){this.columns=columns.split(',');return this;}
 eq(k,v){this.rows=this.rows.filter(r=>r[k]===v);return this;}
 neq(k,v){this.rows=this.rows.filter(r=>r[k]!==v);return this;}
 in(k,values){this.rows=this.rows.filter(r=>values.includes(r[k]));return this;}
 gt(k,v){this.rows=this.rows.filter(r=>r[k]>v);return this;}
 order(k){this.orders.push(k);return this;}
 limit(n){this.cap=n;return this;}
 or(filter){const [,at,id]=filter.match(/^created_at\.lt\.(.*),and\(created_at\.eq\..*,id\.lt\.(.*)\)$/);this.rows=this.rows.filter(r=>r.created_at<at||(r.created_at===at&&r.id<id));return this;}
 then(resolve){this.rows.sort((a,b)=>{for(const k of this.orders){if(a[k]!==b[k])return a[k]>b[k]?-1:1;}return 0;});return Promise.resolve({data:this.rows.slice(0,this.cap).map(r=>Object.fromEntries(this.columns.map(k=>[k,r[k]]))),error:null}).then(resolve);}
}
globalThis.__repairTestDatabase={from:t=>new Query(t)};
globalThis.__repairTestHelpers={isOpenPublicRepair,publicRepair};
let route=await readFile(new URL('../app/api/open-repairs/route.ts',import.meta.url),'utf8');
route=route.replace(/import .*?from 'next\/server';/,`const NextResponse={json:(data,options={})=>new Response(JSON.stringify(data),options)};`).replace(/import .*?from '@\/lib\/marketplace-server';/,`const database=()=>globalThis.__repairTestDatabase;const result=r=>{if(r.error)throw Error();return r.data;};`).replace(/import .*?from '@\/lib\/public-repairs';/,`const {isOpenPublicRepair,publicRepair}=globalThis.__repairTestHelpers;`);
const transpiled=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {GET}=await import('data:text/javascript;base64,'+Buffer.from(transpiled).toString('base64'));
test('feed pages ten eligible live repairs with no repeats past fifty closed rows',async()=>{
 const job=(i,extra={})=>({id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),nd_environment:'live',created_at:'2026-12-13T12:00:00+00:00',title:'Repair '+i,description:'Loose cabinet',zip:'19128',media_urls:[],status:'new',job_status:'new',email:'private@example.com',...extra});
 fixture={requests:[...Array.from({length:55},(_,i)=>job(i+100,{job_status:'completed'})),...Array.from({length:12},(_,i)=>job(i+1)),job(999,{nd_environment:'test'})],nd_bookings:[],offers:[],nd_offers:[]};
 const first=await (await GET(new Request('https://example.com/api/open-repairs'))).json();assert.equal(first.jobs.length,10);assert.ok(first.next_cursor);assert.ok(first.jobs.every(r=>!('email' in r)));assert.equal(first.jobs[0].title,'Repair 12');
 const second=await (await GET(new Request('https://example.com/api/open-repairs?cursor='+first.next_cursor))).json();assert.equal(second.jobs.length,2);assert.equal(second.next_cursor,null);assert.equal(new Set([...first.jobs,...second.jobs].map(j=>j.id)).size,12);
 const bad=await GET(new Request('https://example.com/api/open-repairs?cursor=bad'));assert.equal(bad.status,400);
});
