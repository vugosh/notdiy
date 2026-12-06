"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function sendReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/handyman/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not send the reset email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nd" style={{ maxWidth: 520 }}>
      <h1>Forgot your password?</h1>
      <p>Enter your NotDIY account email. We’ll send a secure link to choose a new password.</p>
      {sent ? (
        <div className="nd-notice" role="status">
          <h2>Check your email</h2>
          <p>If an account exists for that email, you’ll receive a password-reset link. Check your spam folder too.</p>
          <p>Open the latest email and follow its link. Keep the link private.</p>
          <button onClick={() => setSent(false)}>Use another email or request a new link</button>
        </div>
      ) : (
        <form className="nd-card" onSubmit={sendReset}>
          <label htmlFor="reset-email">Account email</label>
          <input id="reset-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
          <div className="nd-actions"><button disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button></div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <Link href="/handyman/login">Back to sign in</Link>
    </div>
  );
}
