"use client";
import UiIcon from "@/components/UiIcon";
import {futureLocalTime} from "@/lib/appointment-time";
import { useState } from "react";
import { Booking, BookingEvent, when } from "@/lib/marketplace-types";
import { REFUND_REASONS } from "@/lib/booking-policy";
export default function BookingControls({
  booking,
  events,
  actor,
  onAction,
}: {
  booking: Booking;
  events: BookingEvent[];
  actor: "customer" | "handyman";
  onAction: (action: string, data: Record<string, unknown>) => Promise<void>;
}) {
  const [mode, setMode] = useState(""),
    [reason, setReason] = useState(""),
    [refundReason, setRefundReason] = useState(""),
    [date, setDate] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function send(action: string, data: Record<string, unknown> = {}) {
    setBusy(true);
    setError("");
    try {
      await onAction(action, data);
      setMode("");
      setReason("");
      setRefundReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }
  const active = !["cancelled", "completed"].includes(booking.status);
  const proposal = events.find((e) => e.action === "reschedule_proposed");
  const accepted =
    proposal &&
    events.some(
      (e) =>
        e.action === "reschedule_confirmed" &&
        e.created_at >= proposal.created_at,
    );
  return (
    <section className="nd-card">
      <span className={"status-pill " + (booking.status === "pending_payment" ? "is-pending" : ["cancelled","completed"].includes(booking.status) ? "is-closed" : "")}>{({pending_payment:"Waiting for booking confirmation",confirmed:"Booking confirmed",awaiting_confirmation:"Waiting for completion confirmation",completed:"Repair completed",cancelled:"Booking cancelled"} as Record<string,string>)[booking.status] || booking.status}</span>
      <h3>Your booking</h3>
      <div className="visit-time"><UiIcon name="calendar"/><div><span>Your appointment</span><strong>{when(booking.appointment_at)}</strong></div></div>
      {actor==="customer"&&<p className="privacy-note"><UiIcon name="check"/>No payment to NotDIY. Pay your handyman directly.</p>}
      <details className="compact-details"><summary>{actor==="customer" ? "Booking payment details" : "Your NotDIY fee"}</summary><p>{actor === "customer" ? "Handyman’s NotDIY fee" : "Your NotDIY fee"}: {booking.payment_status.replaceAll("_", " ")}{booking.refund_status ? " · Refund: " + booking.refund_status : ""}</p></details>
      {booking.status === "pending_payment" && (
        <p>
          Waiting for the handyman’s $10 payment. The address and booking messages will unlock after confirmation. Phone and email stay private.
        </p>
      )}
      {booking.cancellation_reason && (
        <p>Cancellation reason: {booking.cancellation_reason}</p>
      )}
      {booking.refund_decision && (
        <p>Refund decision: {booking.refund_decision}</p>
      )}
      {proposal && !accepted && booking.status === "confirmed" && (
        <div className="nd-notice">
          {proposal.actor} proposed {when(proposal.details.appointment_at!)}.
          {proposal.actor !== actor && (
            <button
              disabled={busy}
              onClick={() =>
                send("reschedule", {
                  appointment_at: proposal.details.appointment_at,
                })
              }
            >
              Accept new appointment
            </button>
          )}
        </div>
      )}
      <div className="nd-actions">
        {active && (
          <button type="button" disabled={busy} onClick={() => setMode("cancel")}>
            Cancel booking
          </button>
        )}
        {booking.status === "confirmed" && (
          <button disabled={busy} onClick={() => setMode("reschedule")}>
            {booking.appointment_at ? "Propose new time" : "Arrange appointment"}
          </button>
        )}
        {actor === "handyman" && booking.status === "confirmed" && (
          <button disabled={busy} onClick={() => send("mark_complete")}>
            Mark work completed
          </button>
        )}
        {actor === "customer" && booking.status === "awaiting_confirmation" && (
          <button disabled={busy} onClick={() => send("confirm_complete")}>
            Confirm completion
          </button>
        )}
        {booking.confirmed_at && (
          <button disabled={busy} onClick={() => setMode("report_problem")}>
            Report a problem
          </button>
        )}
        {actor === "handyman" &&
          booking.payment_status === "paid" &&
          !["requested", "approved", "refunded"].includes(
            booking.refund_status || "",
          ) && (
            <button disabled={busy} onClick={() => setMode("request_refund")}>
              {booking.refund_status === "rejected"
                ? "Appeal refund decision"
                : "Request fee refund"}
            </button>
          )}
      </div>
      {mode && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try { send(
              mode,
              mode === "reschedule"
                ? { appointment_at: futureLocalTime(String(new FormData(e.currentTarget).get("appointment_at")||""),"appointment time") }
                : { reason: mode === "request_refund" ? refundReason + ": " + reason : reason },
            ); } catch(e) {setError(e instanceof Error ? e.message : "Choose a valid appointment time.");}
          }}
        >
          <h4>{({cancel:"Cancel this booking",reschedule:"Suggest a new appointment",request_refund:"Request a fee refund",report_problem:"Report a problem"} as Record<string,string>)[mode] || mode}</h4>
          {mode === "cancel" && (
            <p>
              Cancellation does not automatically refund a confirmed
              introduction fee. Customers pay NotDIY nothing.
            </p>
          )}
          {mode === "request_refund" && (
            <>
              <p>
                Explain what happened and include relevant evidence in your
                description. We aim to review within two business days.
              </p>
              <select
                aria-label="Refund reason"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
              >
                <option value="">Choose a reason</option>
                {REFUND_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </>
          )}
          {mode === "reschedule" ? (
            <label>
              Appointment (your local time)
              <input
                required
                type="datetime-local"
                name="appointment_at"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                onInput={(e) => setDate(e.currentTarget.value)}
              />
            </label>
          ) : (
            <label>
              Explanation
              <textarea
                required
                maxLength={3800}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          <div className="nd-actions">
            <button disabled={busy} type="submit">
              {busy ? "Saving…" : mode === "cancel" ? "Confirm cancellation" : mode === "reschedule" ? "Send new appointment" : "Send request"}
            </button>
            <button type="button" onClick={() => setMode("")}>
              Go back
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {events.length > 0 && (
        <details>
          <summary>Booking activity</summary>
          {events.map((e, i) => (
            <p key={i}>
              {when(e.created_at)} ·{" "}
              {e.actor.startsWith("admin:") ? "Support" : e.actor} ·{" "}
              {e.action.replaceAll("_", " ")}
              {e.details.reason ? ": " + e.details.reason : ""}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
