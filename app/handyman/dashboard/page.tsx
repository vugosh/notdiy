"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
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
import BookingMessages from "@/components/BookingMessages";
import BookingControls from "@/components/BookingControls";
type Item = {
  offer: Offer;
  request: Repair;
  booking: Booking | null;
  events: BookingEvent[];
  contact: Contact | null;
};
type Legacy={offer:{id:string;price_cents:number;status:string;message:string};request:{id:string;title:string;description:string;job_status:string};contact:Contact|null};
export default function Dashboard() {
 const [needsSignIn,setNeedsSignIn]=useState(false);
 const [legacy,setLegacy]=useState<Legacy[]>([]),[wallet,setWallet]=useState(0);
  const [items, setItems] = useState<Item[]>([]),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState("");
  async function load() {
    try {
      const r = await marketplace("dashboard");
      setNeedsSignIn(false);setMessage("");
      setItems(r.items);setLegacy(r.legacy||[]);setWallet(r.legacy_wallet_cents||0);
    } catch (e) {
      if(e instanceof Error && e.message==="Please sign in.")setNeedsSignIn(true);
      setMessage(e instanceof Error ? e.message : "Could not load jobs");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);
  async function recover(id: string) {
    setBusy(id);
    try {
      const r = await marketplace("payment_recovery", { booking_id: id });
      if (!r.paid) {
        const stripe = await loadStripe(
          process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
        );
        if (!stripe) throw new Error("Payment verification is unavailable.");
        const confirmation = await stripe.confirmCardPayment(r.client_secret, {
          payment_method: r.payment_method,
        });
        if (confirmation.error) throw new Error(confirmation.error.message);
        await marketplace("payment_recovery", { booking_id: id });
      }
      setMessage("Payment checked. Refresh if confirmation is still pending.");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setBusy("");
    }
  }
  if(needsSignIn)return <div className="nd"><h1>Sign in to your handyman account</h1><p>Sign in to view your estimates and bookings.</p><Link className="button" href="/handyman?view=login#account">Sign in →</Link></div>;
  return (
    <div className="nd">
      <p className="eyebrow">Your workspace</p><h1>My offers & bookings</h1>
      <p>See the estimates you’ve sent, check appointments, and manage your bookings.</p>
      <div className="nd-actions"><button type="button" onClick={load}>Refresh bookings</button></div>
      {message && (
        <p role="status" className="nd-notice">
          {message}
        </p>
      )}
      {(legacy.length>0||wallet!==0)&&<details className="nd-card"><summary>Previous test history and wallet records</summary><p>Previous wallet balance: {dollars(wallet)}. This balance is preserved separately; new offers are free. No automatic conversion or new $10 charge applies to old offers.</p>{legacy.map(item=><article key={item.offer.id}><h3>{item.request.title}</h3><p>Previous offer: {dollars(item.offer.price_cents)} · {item.offer.status}</p><p>{item.offer.message}</p></article>)}</details>}
      {loading ? (
        <p>Loading…</p>
      ) : items.length === 0 ? (
        <div className="empty-state"><h2>Your next small job starts here.</h2><p>Set up your card, skills, and service ZIP codes. Then browse nearby repairs and send your first free estimate.</p><Link className="button" href="/repair-jobs">Find nearby jobs →</Link></div>
      ) : (
        items.map((item) => (
          <article className="nd-card" key={item.offer.id}>
            <h2>{item.request.title}</h2>
            <p>
              ZIP {item.request.zip} · Your offer:{" "}
              {offerRange(item.offer)} estimated · $10 NotDIY fee if selected. After inspecting the job on site, agree on an exact price close to this range before starting. Explain any increase and get customer approval.
            </p>
            <p>{item.offer.scope}</p>
            {item.offer.materials&&<p>Materials: {item.offer.materials}</p>}
            <p>
              Appointment:{" "}
              {when(item.booking?.appointment_at || item.offer.appointment_at)}
            </p>
            {!item.booking && (
              <p>
                Offer awaiting selection. No fee charged. Expires{" "}
                {when(item.offer.expires_at)}.
              </p>
            )}
            {item.booking?.status === "pending_payment" && (
              <div className="nd-notice">
                <p>
                  The customer selected you. Pay the $10 fee to confirm and
                  unlock the repair address and booking messages.
                </p>
                <Link href="/handyman/billing">Update card</Link>
                <button
                  disabled={busy === item.booking.id}
                  onClick={() => recover(item.booking!.id)}
                >
                  {busy === item.booking.id
                    ? "Checking…"
                    : "Complete $10 payment"}
                </button>
              </div>
            )}
            {item.contact ? (
              <section>
                <h3>Repair address</h3>
                <p>{item.contact.address}</p>
                <p>Use booking messages below to arrange access and timing. Phone and email stay private.</p>
              </section>
            ) : (
              <p>
                The repair address stays private until selection and fee payment. Phone and email are never shared.
              </p>
            )}
            {item.booking?.confirmed_at && <BookingMessages key={item.booking.id} bookingId={item.booking.id} actor="handyman"/>}
            {item.booking && (
              <BookingControls
                booking={item.booking}
                events={item.events}
                actor="handyman"
                onAction={async (action, data) => {
                  await marketplace("handyman_action", {
                    booking_id: item.booking!.id,
                    booking_action: action,
                    ...data,
                  });
                  await load();
                }}
              />
            )}
          </article>
        ))
      )}
    </div>
  );
}
