"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { passwordError, recoveryTokens } from "@/lib/password-recovery";

export default function ResetPasswordPage() {
  const client = useRef<SupabaseClient | null>(null);
  const initialized = useRef(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Protect the one-time fragment from Strict Mode effect replays.
    if (initialized.current) return;
    initialized.current = true;
    const tokens = recoveryTokens(window.location.hash);
    // Remove bearer credentials from browser history immediately; never persist or log them.
    window.history.replaceState(null, "", window.location.pathname);
    if ("error" in tokens) {
      setError(tokens.error!);
      setChecking(false);
      return;
    }
    const recovery = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "notdiy-password-recovery" },
    });
    client.current = recovery;
    recovery.auth.setSession({ access_token: tokens.accessToken!, refresh_token: tokens.refreshToken! })
      .then(async ({ error }) => {
        if (error) throw error;
        const verified = await recovery.auth.getUser();
        if (verified.error || !verified.data.user) throw new Error("Invalid recovery session");
        setReady(true);
      })
      .catch(() => setError("This reset link is invalid or has expired. Please request a new one."))
      .finally(() => setChecking(false));
  }, []);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validation = passwordError(password, confirmation);
    if (validation) return setError(validation);
    if (!ready || !client.current) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await client.current.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirmation("");
      setReady(false);
      setDone(true);
      // Discard this recovery session. The user signs in with their new password.
      await client.current.auth.signOut({ scope: "local" });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update your password. Request a new link if this one has expired.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nd" style={{ maxWidth: 520 }}>
      <h1>Choose a new password</h1>
      {checking && <p role="status">Checking your secure reset link…</p>}
      {done ? <div className="nd-notice" role="status"><h2>Password updated</h2><p>Sign in to NotDIY with your new password.</p><Link href="/handyman/login">Sign in</Link></div> : ready && (
        <form className="nd-card" onSubmit={save}>
          <label htmlFor="new-password">New password</label>
          <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
          <label htmlFor="confirm-password">Confirm new password</label>
          <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} />
          <div className="nd-actions"><button disabled={busy}>{busy ? "Saving…" : "Save new password"}</button></div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!checking && !done && <p><Link href="/handyman/forgot-password">Request a new reset link</Link></p>}
    </div>
  );
}
