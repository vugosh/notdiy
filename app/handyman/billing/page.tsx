"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { marketplace } from "@/lib/marketplace-client";
export default function Billing() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false),
    [consent, setConsent] = useState(false),
    [skills, setSkills] = useState(""),
    [zips, setZips] = useState("");
  useEffect(() => {
    async function load() {
      try {
        const id = new URLSearchParams(window.location.search).get(
          "session_id",
        );
        if (id) {
          await marketplace("finish_setup", { session_id: id });
          window.history.replaceState(null, "", "/handyman/billing");
          setMessage("Your card is ready.");
        }
        const b = await marketplace("billing");
        setReady(b.ready);
        setSkills(b.skills);
        setZips(b.service_zips);
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Could not load billing.");
      }
    }
    load();
  }, []);
  return (
    <div className="nd" style={{maxWidth:760}}>
      <p className="eyebrow">Your account</p><h1>Skills, area & payment card</h1>
      <p>
        Tell customers what you do and where you work. Add a card for the $10 fee charged only when a customer selects your offer.
      </p>
      <p className={"status-pill " + (ready ? "" : "is-pending")}>
        {ready
          ? "Card ready for bookings"
          : "Card setup needed before your first offer"}
      </p>
      <form
        className="nd-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = await marketplace("setup_card", {
              consent,
              skills,
              service_zips: zips,
            });
            window.location.assign(r.url);
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "Could not save card.");
            setBusy(false);
          }
        }}
      >
        <label>
          Your repair skills
          <textarea
            required
            maxLength={2000}
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder="Door adjustments, cabinet hardware, furniture assembly…"
          />
        </label>
        <label>
          Service ZIP codes
          <input
            required
            maxLength={1000}
            value={zips}
            onChange={(e) => setZips(e.target.value)}
            placeholder="19127, 19128, 19129"
          />
        </label>
        <label className="nd-check">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>
            I authorize NotDIY to save my card and automatically charge $10 each
            time a customer selects my offer. I understand that cancellation
            does not automatically qualify for a refund. I agree to the{" "}
            <Link href="/booking-policy">booking and refund policy</Link>.
          </span>
        </label>
        <button disabled={busy || !consent}>
          {busy
            ? "Opening secure card setup…"
            : ready
              ? "Update card and settings"
              : "Add card securely"}
        </button>
        <p>You won’t be charged for adding a card or sending estimates. Card details are entered securely with Stripe.</p>
      </form>
      {message && <p role="status">{message}</p>}
      <Link href="/handyman/dashboard">Return to dashboard</Link>
    </div>
  );
}
