"use client";
import {useCallback,useEffect,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {when} from '@/lib/marketplace-types';
type Message={id:string;actor:'customer'|'handyman';message:string;created_at:string};
export default function BookingMessages({bookingId,actor,credentials}:{bookingId:string;actor:'customer'|'handyman';credentials?:Record<string,string>|null}) {
 const [messages,setMessages]=useState<Message[]>([]),[text,setText]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[canSend,setCanSend]=useState(false),[hasMore,setHasMore]=useState(false);
 const email=credentials?.email,tracking=credentials?.tracking_number;
 const request=useCallback(async(extra:Record<string,unknown>={})=>{
  const {data}=await supabase.auth.getSession();
  const response=await fetch('/api/booking-messages',{method:'POST',headers:{'Content-Type':'application/json',...(data.session?{Authorization:'Bearer '+data.session.access_token}:{})},body:JSON.stringify({booking_id:bookingId,...(actor==='customer'?{email,tracking_number:tracking}:{}),...extra})});
  const json=await response.json();if(!response.ok)throw new Error(json.error||'Messages unavailable.');return json;
 },[bookingId,actor,email,tracking]);
 const refresh=useCallback(async()=>{try{const data=await request();setMessages(data.messages);setCanSend(data.can_send);setHasMore(data.has_more);setError('');}catch(e){setError(e instanceof Error?e.message:'Messages unavailable.');}finally{setLoading(false);}},[request]);
 useEffect(()=>{let alive=true;void request().then(data=>{if(alive){setMessages(data.messages);setCanSend(data.can_send);setHasMore(data.has_more);}}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});const timer=setInterval(()=>{if(!document.hidden)void refresh();},60000);return()=>{alive=false;clearInterval(timer);};},[request,refresh]);
 return <section className="nd-card booking-messages" aria-label="Booking messages"><div className="messages-heading"><h3>Booking messages</h3><button type="button" disabled={busy} onClick={refresh}>Refresh messages</button></div><p className="field-hint">Arrange your appointment and ask questions here. Phone numbers and email addresses stay private. Messages refresh every minute.</p>
 {hasMore&&<button type="button" disabled={busy} onClick={async()=>{setBusy(true);try{const data=await request({before:messages[0]?.id});setMessages(old=>[...data.messages,...old]);setHasMore(data.has_more);}catch(e){setError(e instanceof Error?e.message:'Could not load earlier messages.');}finally{setBusy(false);}}}>Show earlier messages</button>}
 <div className="message-list" tabIndex={0} aria-label="Conversation">{loading?<p>Loading messages…</p>:!messages.length?<p className="field-hint">Start with a message to arrange a convenient visit.</p>:messages.map(m=><article key={m.id} className={'message-bubble '+(m.actor===actor?'is-mine':'')}><strong>{m.actor===actor?'You':m.actor==='customer'?'Customer':'Handyman'}</strong><p>{m.message}</p><small>{when(m.created_at)}</small></article>)}</div>
 {error&&<p role="alert" className="nd-notice">{error}</p>}
 {canSend&&<form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{const data=await request({message:text});setMessages(data.messages);setHasMore(data.has_more);setCanSend(data.can_send);setText('');}catch(e){setError(e instanceof Error?e.message:'Message not sent.');}finally{setBusy(false);}}}><label>Your message<textarea maxLength={2000} required value={text} onChange={e=>setText(e.target.value)} placeholder="For example: Would Thursday afternoon work for the visit?" disabled={busy}/></label><button disabled={busy||!text.trim()}>{busy?'Sending…':'Send message'}</button></form>}
 {!loading&&!canSend&&!error&&<p className="field-hint">This booking is closed. You can still read your messages.</p>}
 </section>;
}
