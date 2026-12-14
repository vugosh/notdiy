"use client";
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {PublicRepair} from '@/lib/public-repairs';
type Feed={jobs:PublicRepair[];next_cursor:string|null};
export default function OpenRepairs() {
  const [feed,setFeed]=useState<Feed>({jobs:[],next_cursor:null});
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[loaded,setLoaded]=useState(false);
  const inFlight=useRef(false),expanded=useRef(false);
  const load=useCallback(async(cursor?:string)=>{
    if(inFlight.current)return;
    inFlight.current=true;setLoading(true);setError('');
    try {
      const response=await fetch('/api/open-repairs'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      setFeed(old=>({jobs:cursor?[...old.jobs,...data.jobs.filter((j:PublicRepair)=>!old.jobs.some(o=>o.id===j.id))]:data.jobs,next_cursor:data.next_cursor}));
      setLoaded(true);
    }catch {setError('We couldn’t load the repair requests. Please try again.');}
    finally {inFlight.current=false;setLoading(false);}
  },[]);
  useEffect(()=>{load();const timer=setInterval(()=>{if(!document.hidden&&!expanded.current)load();},60000);return()=>clearInterval(timer);},[load]);
  return <section className="home-section shell open-repairs" aria-labelledby="open-repairs-heading">
    <div className="section-heading"><div><p className="eyebrow">Open repair requests</p><h2 id="open-repairs-heading">Small repairs waiting for help.</h2></div><p>Real requests from customers.<br /> See something you can fix?</p></div>
    <div className="open-repairs-grid" aria-busy={loading}>
      {feed.jobs.map(job=><article className="open-repair-card" key={job.id}>
        {job.media_urls[0]&&(/\.(mp4|mov|webm)(?:\?|$)/i.test(job.media_urls[0])?<a className="repair-media-link" href={job.media_urls[0]} target="_blank" rel="noreferrer">View repair video ↗</a>:<a className="repair-photo-link" href={job.media_urls[0]} target="_blank" rel="noreferrer" aria-label={"View full-size repair photo: "+job.title}><img src={job.media_urls[0]} alt="Customer’s repair" loading="lazy" referrerPolicy="no-referrer" /></a>)}
        <div className="open-repair-body"><p className="repair-meta">ZIP {job.zip} · <time dateTime={job.created_at}>{new Date(job.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})}</time></p><h3>{job.title}</h3><p className="repair-excerpt">{job.description}</p><Link href="/handyman?view=signup#account">Sign up to send a free estimate →</Link></div>
      </article>)}
    </div>
    {loading&&!loaded&&<p role="status" className="repair-feed-note">Loading open repairs…</p>}
    {loaded&&!feed.jobs.length&&!error&&<p className="repair-feed-note">No open repair requests right now. New requests will appear here as customers post them.</p>}
    {error&&<p role="status" className="repair-feed-note">{error} <button className="text-link" onClick={()=>load(feed.next_cursor||undefined)}>Try again</button></p>}
    {feed.next_cursor&&<div className="repair-feed-more"><button className="button button-secondary" disabled={loading} onClick={()=>{expanded.current=true;load(feed.next_cursor!);}}>{loading?'Loading…':'Show more repairs'}</button></div>}
    <div className="repair-feed-join"><div><h3>Can you help?</h3><p>Sign up as a handyman to send a free estimate. Already registered? <Link href="/handyman?view=login#account">Sign in</Link>.</p></div><Link className="button" href="/handyman?view=signup#account">Sign up as a handyman <span aria-hidden="true">→</span></Link></div>
    <p className="repair-feed-note">Customer contact details and exact addresses stay private until a booking is confirmed.</p>
  </section>;
}
