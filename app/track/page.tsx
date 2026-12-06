"use client";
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
import BookingControls from "@/components/BookingControls";
type View = {
  request: Repair;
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
  }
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
      await load(credentials);
      setMessage(
        "Selection received. We will confirm after the handyman’s fee is paid.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Selection failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nd">
      <h1>View your request and offers</h1>
      <p>
        NotDIY is free for customers. Pay your handyman directly after the
        repair.
      </p>
      <form
        className="nd-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage("");
          const c = {
            email: email.trim().toLowerCase(),
            tracking_number: tracking.trim(),
          };
          try {
            await load(c);
            setCredentials(c);
          } catch (e) {
            setView(null);
            setMessage(e instanceof Error ? e.message : "Request not found");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Tracking number
          <input
            required
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
          />
        </label>
        <button disabled={busy}>{busy ? "Checking…" : "View request"}</button>
      </form>
      {message && (
        <p role="status" className="nd-notice">
          {message}
        </p>
      )}
      {view && (
        <>
          <section className="nd-card">
            <h2>{view.request.title}</h2>
            <p>{view.request.description}</p>
            <p>ZIP {view.request.zip}</p>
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
              <h2>Your handyman</h2>
              <p>{view.contact.full_name}</p>
              <p>
                {view.contact.phone} · {view.contact.email}
              </p>
            </section>
          )}
          <h2>Compare up to three offers</h2>
          {view.offers.length === 0 && <p>No offers yet. Please check back.</p>}
          {view.offers.map((o) => (
            <article key={o.id} className="nd-card">
              <h3>
                {o.handyman_name} · {offerRange(o)}
              </h3>
              <p>{o.scope}</p>
              <p>Materials: {o.materials}</p>
              <p>Exclusions: {o.exclusions || "None specified"}</p>
              <p>Appointment: {when(o.appointment_at)}</p>
              <p>Offer expires: {when(o.expires_at)}</p>
              <button
                disabled={
                  busy ||
                  !!(view.booking && view.booking.status !== "cancelled") ||
                  new Date(o.expires_at).getTime() <= Date.now()
                }
                onClick={() => {
                  setChosen(o);
                  setAgreed(false);
                }}
              >
                Select this handyman
              </button>
            </article>
          ))}
        </>
      )}
      {view?.legacy&&view.legacy.offers.length>0&&<details className="nd-card"><summary>Previous test offers</summary><p>These offers predate the new booking fee. No new fee has been charged.</p>{view.legacy.offers.map(o=><p key={o.id}>{offerRange(o)} · {o.status} · {o.message}</p>)}{view.legacy.contact&&<p>Previously selected handyman: {view.legacy.contact.full_name} · {view.legacy.contact.email} · {view.legacy.contact.phone}</p>}</details>}
      {chosen && (
        <section
          className="nd-card"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm your selection"
        >
          <h2>Confirm your selection</h2>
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
        </section>
      )}
    </div>
  );
}
