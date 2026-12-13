import {NextResponse} from 'next/server';
import {database,result} from '@/lib/marketplace-server';
import {isOpenPublicRepair,publicRepair,PublicRepair} from '@/lib/public-repairs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Position={at:string;id:string};
const encode=(p:Position)=>Buffer.from(JSON.stringify(p)).toString('base64url');
export async function GET(req:Request) {
  const headers={'Cache-Control':'no-store'};
  let position:Position|null=null;
  const cursor=new URL(req.url).searchParams.get('cursor');
  if(cursor) {
    try { position=JSON.parse(Buffer.from(cursor,'base64url').toString());
      if(!position || !/^\d{4}-\d\d-\d\dT[\d:.+-]+Z?$/.test(position.at)||!Number.isFinite(Date.parse(position.at))||!/^[-a-f0-9]{36}$/i.test(position.id))throw new Error();
    } catch {return NextResponse.json({error:'Invalid page. Please refresh the repair list.'},{status:400,headers});}
  }
  try {
    const db=database(),jobs:PublicRepair[]=[];
    // Only live requests may be promoted publicly, even on preview deployments.
    // Read limited safe columns; contact details and access tokens never leave the database.
    for(let page=0;page<10;page++) {
      let query=db.from('requests').select('id,title,description,zip,created_at,media_urls,status,job_status').eq('nd_environment','live').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);
      if(position)query=query.or(`created_at.lt.${position.at},and(created_at.eq.${position.at},id.lt.${position.id})`);
      const rows=result(await query);
      if(!rows.length)return NextResponse.json({jobs,next_cursor:null},{headers});
      const ids=rows.map(r=>r.id);
      const [bookings,legacy,offers]=await Promise.all([
        db.from('nd_bookings').select('request_id').eq('payment_mode','live').in('request_id',ids).neq('status','cancelled'),
        db.from('offers').select('request_id').in('request_id',ids).eq('status','accepted'),
        db.from('nd_offers').select('request_id').eq('payment_mode','live').in('request_id',ids).gt('expires_at',new Date().toISOString()),
      ]);
      const blocked=new Set<string>([...result(bookings),...result(legacy)].map(b=>b.request_id));
      const counts=new Map<string,number>();for(const o of result(offers))counts.set(o.request_id,(counts.get(o.request_id)||0)+1);
      for(const row of rows) {
        if(isOpenPublicRepair(row,blocked,row.id,counts.get(row.id)||0)) {
          if(jobs.length===10)return NextResponse.json({jobs,next_cursor:encode(position!)},{headers});
          jobs.push(publicRepair(row));
        }
        position={at:row.created_at,id:row.id};
      }
      if(rows.length<50)return NextResponse.json({jobs,next_cursor:null},{headers});
    }
    return NextResponse.json({jobs,next_cursor:position?encode(position):null},{headers});
  } catch { return NextResponse.json({error:'Repairs are unavailable right now. Please try again.'},{status:503,headers}); }
}
