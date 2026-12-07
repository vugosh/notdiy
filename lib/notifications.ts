import {paymentMode} from "@/lib/payment-mode";
import {database,result} from './marketplace-server';
export async function deliverNotifications(bookingId?:string) {
 if(!process.env.RESEND_API_KEY||!process.env.NOTIFICATION_FROM_EMAIL)return {configured:false,delivered:0};
 const db=database();let query=db.from('nd_notifications').select('*').eq("payment_mode",paymentMode()).is('delivered_at',null).lt('attempts',10).order('created_at').limit(4);
 if(bookingId)query=query.eq('booking_id',bookingId);
 const rows=result(await query);let delivered=0;
 for(const row of rows){
  result(await db.from('nd_notifications').update({attempts:row.attempts+1}).eq('id',row.id));
  try{
   const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'notdiy-notification-'+row.id},body:JSON.stringify({from:process.env.NOTIFICATION_FROM_EMAIL,...(process.env.NOTIFICATION_REPLY_TO_EMAIL?{reply_to:process.env.NOTIFICATION_REPLY_TO_EMAIL}:{}),to:[row.recipient],subject:row.subject,text:row.message}),signal:AbortSignal.timeout(8000)});
   if(response.ok){result(await db.from('nd_notifications').update({delivered_at:new Date().toISOString()}).eq('id',row.id));delivered++;}
  }catch{ /* Retain in the admin queue for retry. Never log private email content. */ }
 }
 return {configured:true,delivered};
}
