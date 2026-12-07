"use client";
import { useEffect, useState } from "react";
import { marketplace } from "@/lib/marketplace-client";
import { Booking, BookingEvent, when } from "@/lib/marketplace-types";
export default function Admin() {
 const [pendingEmail,setPendingEmail]=useState(0),[emailReady,setEmailReady]=useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]),
    [events, setEvents] = useState<(BookingEvent & { booking_id: string })[]>(
      [],
    ),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      const r = await marketplace("admin_list");
      setBookings(r.bookings);setPendingEmail(r.notifications?.length||0);setEmailReady(r.email_configured);
      setEvents(r.events);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Access denied");
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function act(id: string, action: string) {
    const reason = window.prompt("Decision reason / support note");
    if (!reason) return;
    setBusy(true);
    try {
      await marketplace("admin_action", {
        booking_id: id,
        booking_action: action,
        reason,
      });
      setMessage("Action recorded.");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nd">
      <h1>Booking and refund administration</h1>
      <p>Email delivery: {emailReady?'Configured':'Not configured'} · Pending notifications: {pendingEmail}</p>
      <button onClick={async()=>{const {data}=await (await import('@/lib/supabaseClient')).supabase.auth.getSession();const r=await fetch('/api/notifications',{method:'POST',headers:{Authorization:'Bearer '+data.session?.access_token}});setMessage(r.ok?'Delivery retry completed.':'Could not retry delivery.');await load();}}>Retry pending notifications</button>
      <p>Only explicitly authorized administrators can access these records.</p>
      <button onClick={load}>Refresh</button>
      <button disabled={busy} onClick={async()=>{setBusy(true);try{const r=await marketplace("admin_payment_check");const failed=Object.entries(r.checks as Record<string,boolean>).filter(([,ok])=>!ok).map(([name])=>name);setMessage(`${r.mode === "live" ? "Live" : "Sandbox"} Stripe: ${failed.length ? "API checks failed: "+failed.join(", ") : "all five read-only API checks passed"}. Webhook secret: ${r.webhook_configured ? "configured" : "missing"}. Selection: ${r.bookings_open ? "open" : "closed"}. No money moved.`);}catch(e){setMessage(e instanceof Error?e.message:"Payment check failed.");}finally{setBusy(false);}}}>Check Stripe connection (no charge)</button>
      {message && <p role="status">{message}</p>}
      {bookings.map((b) => (
        <article className="nd-card" key={b.id}>
          <h2>Booking {b.id}</h2>
          <p>Request: {b.request_id}</p>
          <p>Handyman: {b.handyman_id}</p>
          <p>
            {b.status} · $10 fee: {b.payment_status} · Refund:{" "}
            {b.refund_status || "None"}
          </p>
          <p>Appointment: {when(b.appointment_at)}</p>
          <p>Cancellation: {b.cancellation_reason || "None"}</p>
          <p>Refund request: {b.refund_reason || "None"}</p>
          <p>Decision: {b.refund_decision || "None"}</p>
          <div className="nd-actions">
            {b.refund_status === "requested" && (
              <>
                <button
                  disabled={busy}
                  onClick={() => act(b.id, "approve_refund")}
                >
                  Approve $10 refund
                </button>
                <button
                  disabled={busy}
                  onClick={() => act(b.id, "reject_refund")}
                >
                  Reject with reason
                </button>
              </>
            )}
            {b.payment_status === "refund_pending" && (
              <button disabled={busy} onClick={() => act(b.id, "retry_refund")}>
                Check / retry refund
              </button>
            )}
            {b.status === "pending_payment" && (
              <button
                disabled={busy}
                onClick={() => act(b.id, "reconcile_payment")}
              >
                Check payment status
              </button>
            )}
          </div>
          <details>
            <summary>Activity and evidence</summary>
            {events
              .filter((e) => e.booking_id === b.id)
              .map((e, i) => (
                <p key={i}>
                  {when(e.created_at)} · {e.actor} · {e.action}:{" "}
                  {e.details.reason || e.details.appointment_at || ""}
                </p>
              ))}
          </details>
        </article>
      ))}
    </div>
  );
}
