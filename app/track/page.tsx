"use client";
import {readRequestAccess,isRequestAccessToken,cachedRequestAccess,REQUEST_ACCESS_SESSION_KEY} from "@/lib/request-access";
import { useEffect, useState } from "react";
import { marketplace } from "@/lib/marketplace-client";
import {
  Booking,
  BookingEvent,
  Contact,
  Offer,
  Repair,
  dollars,
  offerRange,
  when,
} from "@/lib/marketplace-types";
import UiIcon from "@/components/UiIcon";
import Dialog from "@/components/Dialog";
import BookingControls from "@/components/BookingControls";
type View = {
  request: Repair & {request_code?:string};
  selection_open: boolean;
  legacy?:{offers:{id:string;price_cents:number;status:string;message:string}[];contact:Contact|null;job_status:string};
  offers: Offer[];
  booking: Booking | null;
  events: BookingEvent[];
  contact: Contact | null;
};
export default function Track() {
  const [email, setEmail] = useState(""),
    [tracking, setTracking] = useState(""),
    [credentials, setCredentials] = useState<Record<string, string> | null>(
      null,
    ),
    [view, setView] = useState<View | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [chosen, setChosen] = useState<Offer | null>(null),
    [agreed, setAgreed] = useState(false);
  async function load(c: Record<string, string>) {
    const r = await marketplace("track", c);
    setView(r);
    try { sessionStorage.setItem(REQUEST_ACCESS_SESSION_KEY,JSON.stringify({...c,expires_at:Date.now()+12*60*60*1000})); } catch { /* Private browsing can disable storage; email links still work. */ }
    return r;
  }
  useEffect(() => {
    function openPrivateLink() {
      let c=readRequestAccess(window.location.hash);
      if(!c&&!window.location.hash) { try {c=cachedRequestAccess(sessionStorage.getItem(REQUEST_ACCESS_SESSION_KEY));}catch{} }
      if(!c)return;
      window.history.replaceState(null,"",window.location.pathname+window.location.search);
      setEmail(c.email);setCredentials(c);setView(null);setMessage("");setBusy(true);
      load(c).catch(e=>{setCredentials(null);try{sessionStorage.removeItem(REQUEST_ACCESS_SESSION_KEY);}catch{}setMessage(e.message);}).finally(()=>setBusy(false));
    }
    openPrivateLink();
    window.addEventListener("hashchange",openPrivateLink);
    return()=>window.removeEventListener("hashchange",openPrivateLink);
  },[]);
  useEffect(() => {
    if (!credentials || view?.booking?.status !== "pending_payment") return;
    const timer = setInterval(() => load(credentials).catch(() => {}), 60000);
    return () => clearInterval(timer);
  }, [credentials, view?.booking?.status]);
  async function select() {
    if (!chosen || !credentials) return;
    setBusy(true);
    setMessage("");
    try {
      await marketplace("select", { ...credentials, offer_id: chosen.id });
      setChosen(null);
      const updated = await load(credentials);
      setMessage(updated.booking?.status === "confirmed" ? "Your booking is confirmed. Your handyman’s contact details are below." : "Your selection is saved. We’ll confirm the booking after the handyman’s fee is paid.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Selection failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nd">
      <p className="eyebrow">For your home</p><h1>My repair request</h1>
      <p>
        Open the private link in your confirmation email. Need another link? Enter your email and short request code below.
      </p>
      <details className="request-lookup" open={!view}><summary>{view ? "Look up a different request" : "Find your request"}</summary><form
        className="nd-card"
        onSubmit={async (e) => {
          e.preventDefault();
          try{sessionStorage.removeItem(REQUEST_ACCESS_SESSION_KEY);}catch{}
          setBusy(true);
          setMessage("");
          const c = {
            email: email.trim().toLowerCase(),
            tracking_number: tracking.trim(),
          };
          try {
            if(isRequestAccessToken(tracking.trim())) { await load(c); setCredentials(c); }
            else { setView(null);setCredentials(null); const r=await marketplace("send_request_link",{email:c.email,request_code:tracking.trim()});setMessage(r.message); }
          } catch (e) {
            setView(null);
            setMessage(e instanceof Error ? e.message : "Request not found");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Email used for the request
          <input
            required
            type="email"
            disabled={busy}
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Request code
          <input
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="For example: 4827"
            inputMode="numeric"
            maxLength={32}
            disabled={busy}
            onFocus={e=>e.currentTarget.select()}
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
          />
        </label>
        <p className="field-hint">You don’t need a customer account. Your request code is in your confirmation email. We’ll send the private link only to the email used for the request.</p><button disabled={busy}>{busy ? "Please wait…" : "Email me my request link"}</button>
      </form></details>
      {message && (
        <p role="status" className="nd-notice">
          {message}
        </p>
      )}
      {view && (
        <>
          <section className="nd-card request-overview">
            {view.request.request_code && <span className="status-pill">Request #{view.request.request_code}</span>}
            <h2>{view.request.title}</h2>
            <p className="icon-line"><UiIcon name="pin"/>ZIP {view.request.zip}</p><details className="compact-details"><summary>Repair description</summary><p>{view.request.description}</p></details>
            <button
              disabled={busy}
              onClick={() =>
                load(credentials!).catch((e) => setMessage(e.message))
              }
            >
              Refresh status
            </button>
          </section>
          {view.booking && (
            <BookingControls
              booking={view.booking}
              events={view.events}
              actor="customer"
              onAction={async (action, data) => {
                await marketplace("customer_action", {
                  ...credentials,
                  booking_id: view.booking!.id,
                  booking_action: action,
                  ...data,
                });
                await load(credentials!);
              }}
            />
          )}
          {view.contact && (
            <section className="nd-card">
              <h2>Your handyman</h2><p>{view.contact.full_name || "Your selected handyman"}</p><div className="contact-actions">{view.contact.phone&&<a className="button button-secondary" href={"tel:"+view.contact.phone}>Call handyman</a>}{view.contact.email&&<a className="button button-secondary" href={"mailto:"+view.contact.email}><UiIcon name="mail"/>Email handyman</a>}</div>
            </section>
          )}
          {!view.selection_open && <p className="nd-notice" role="note">Your repair request is saved. Handyman offers and selection are not available yet. You can check this page later using your private email link.</p>}
          <h2>{view.booking&&view.booking.status!=="cancelled" ? "Your selected estimate" : "Compare your estimates"}</h2><p className="field-hint">Estimated range now. Final price agreed before work.</p>
          {view.offers.length === 0 && <div className="empty-state"><h3>No estimates yet</h3><p>{view.selection_open ? "Your repair is posted. Check back here to compare offers from local handymen." : "Your repair is saved. Estimates will appear here when offers become available."}</p></div>}
          <div className="offer-grid">
          {view.offers.map((o) => (
            <article key={o.id} className="nd-card estimate-card">
              <div className="estimate-person"><span className="mini-icon"><UiIcon name="person"/></span><h3>{o.handyman_name || "Local handyman"}</h3></div>
              <p className="offer-price">{offerRange(o)}<span>Estimated repair price</span></p><div className="visit-time"><UiIcon name="calendar"/><div><span>{view.booking?.offer_id===o.id ? "Agreed visit" : "Proposed visit"}</span><strong>{when(view.booking?.offer_id===o.id ? view.booking.appointment_at : o.appointment_at)}</strong></div></div>
              <details className="compact-details"><summary>Work & materials</summary><p>{o.scope}</p><p><strong>Materials:</strong> {o.materials}</p><p><strong>Not included:</strong> {o.exclusions || "None specified"}</p><p>Accept by {when(o.expires_at)}</p></details>
              <button
                disabled={
                  busy ||
                  !view.selection_open ||
                  !!(view.booking && view.booking.status !== "cancelled") ||
                  new Date(o.expires_at).getTime() <= Date.now()
                }
                onClick={() => {
                  setChosen(o);
                  setAgreed(false);
                }}
              >
                {view.booking?.offer_id===o.id&&view.booking.status!=="cancelled" ? "Selected" : "Choose this handyman"}
              </button>
            </article>
          ))}</div>
        </>
      )}
      {view?.legacy&&view.legacy.offers.length>0&&<details className="nd-card"><summary>Previous test offers</summary><p>These offers predate the new booking fee. No new fee has been charged.</p>{view.legacy.offers.map(o=><p key={o.id}>{offerRange(o)} · {o.status} · {o.message}</p>)}{view.legacy.contact&&<p>Previously selected handyman: {view.legacy.contact.full_name} · {view.legacy.contact.email} · {view.legacy.contact.phone}</p>}</details>}
      {chosen && (
        <Dialog title="Confirm your choice" onClose={() => setChosen(null)}>
          {message && <p className="nd-notice" role="alert">{message}</p>}
          <p>
            Estimated {offerRange(chosen)}. After an on-site inspection, agree on an exact price close to this range before work starts. Any increase requires an explanation and your approval. Pay the handyman directly after the repair.
          </p>
          <p>{chosen.scope}</p>
          <p>{when(chosen.appointment_at)}</p>
          <p>
            Your contact details and full address will be shared with this
            handyman after their $10 fee is paid. You pay NotDIY nothing.
          </p>
          <label className="nd-check">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>
              I understand this price range is an estimate, agree to the scope and appointment, and authorize this
              contact exchange.
            </span>
          </label>
          <div className="nd-actions">
            <button disabled={!agreed || busy} onClick={select}>
              Confirm selection
            </button>
            <button disabled={busy} onClick={() => setChosen(null)}>
              Go back
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
