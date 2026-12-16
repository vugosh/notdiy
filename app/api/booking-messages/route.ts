import {NextResponse} from 'next/server';
import {authenticated,customerRequest,database,optionalResult,result,siteUrl} from '@/lib/marketplace-server';
import {paymentMode} from '@/lib/payment-mode';
import {containsContactDetails} from '@/lib/booking-policy';
import {publicRepairText} from '@/lib/public-repairs';
import {deliverNotifications} from '@/lib/notifications';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req:Request) {
 try {
  const origin=req.headers.get('origin');
  const allowed=new Set([siteUrl(),...(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_BRANCH_URL?['https://'+process.env.VERCEL_BRANCH_URL]:[])]);
  if(origin&&!allowed.has(origin))return NextResponse.json({error:'Invalid origin'},{status:403});
  const body=await req.json();
  if(!/^[0-9a-f-]{36}$/i.test(String(body.booking_id||'')))throw new Error('Booking unavailable.');
  const db=database();
  // Derive the sender from verified credentials, never from client-provided actor data.
  let query=db.from('nd_bookings').select('id,request_id,handyman_id,status,confirmed_at,payment_status').eq('id',body.booking_id).eq('payment_mode',paymentMode());
  let actor:'customer'|'handyman';
  if(body.email||body.tracking_number) {
   const repair=await customerRequest(req,body);query=query.eq('request_id',repair.id);actor='customer';
  } else {
   const user=await authenticated(req);query=query.eq('handyman_id',user.id);actor='handyman';
  }
  const booking=optionalResult(await query.maybeSingle());
  if(!booking)return NextResponse.json({error:'Booking unavailable.'},{status:403});
  if(!booking.confirmed_at)return NextResponse.json({error:'Messages open after booking confirmation.'},{status:403});
  if(body.message!==undefined) {
   const message=typeof body.message==='string'?body.message.trim():'';
   if(!message||message.length>2000)throw new Error('Write a message of up to 2,000 characters.');
   if(containsContactDetails(message))throw new Error('Please keep phone numbers, email addresses, and links private. Arrange everything here in booking messages.');
   if(!result(await db.rpc('nd_rate_limit',{p_key:'message:'+booking.id+':'+actor})))throw new Error('Too many messages. Please try again later.');
   result(await db.rpc('nd_send_booking_message',{p_booking:booking.id,p_actor:actor,p_message:message,p_mode:paymentMode()}));
   try { await deliverNotifications(booking.id); } catch { /* Durable notification outbox retains failures. */ }
  }
  let messages=db.from('nd_booking_messages').select('id,actor,message,created_at').eq('booking_id',booking.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(101);
  if(body.before) {
   const cursor=optionalResult(await db.from('nd_booking_messages').select('id,created_at').eq('booking_id',booking.id).eq('id',body.before).maybeSingle());
   if(!cursor)throw new Error('Message history unavailable.');
   messages=messages.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
  }
  const rows=result(await messages);
  return NextResponse.json({messages:rows.slice(0,100).reverse().map(m=>({...m,message:publicRepairText(m.message)})),has_more:rows.length>100,can_send:['confirmed','awaiting_confirmation'].includes(booking.status)},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Could not load booking messages.'},{status:400});}
}
