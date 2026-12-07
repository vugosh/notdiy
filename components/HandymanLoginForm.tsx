"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export default function HandymanLoginPage({ embedded = false }: { embedded?: boolean }) {
  const Heading = embedded ? "h2" : "h1";
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      if (!data.user) {
        setMessage("Could not sign in. Please try again.");
        return;
      }

      setMessage("Signed in. Opening your dashboard…");
      setTimeout(() => router.push("/handyman/dashboard"), 500);
    } catch (err: any) {
      setMessage(err?.message ?? "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return <div className={embedded ? "nd auth-page hub-auth" : "nd auth-page"}><Heading>Welcome back.</Heading><p className="auth-intro">Sign in to manage your offers, bookings, and payment settings.</p><form className="nd-card" onSubmit={handleLogin}><label htmlFor="login-email">Email address<input id="login-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={loading} placeholder="you@example.com"/></label><label htmlFor="login-password">Password<input id="login-password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={loading}/></label><p style={{fontSize:13,textAlign:"right"}}><Link href="/handyman/forgot-password">Forgot your password?</Link></p><button type="submit" disabled={loading}>{loading?"Signing in…":"Sign in"}<span aria-hidden="true">→</span></button>{message&&<p role="status" className="nd-notice">{message}</p>}</form><p className="form-bottom">New to NotDIY? <Link href="/handyman?view=signup#account">Join as a handyman</Link></p><p className="form-bottom">Looking for your repair? <Link href="/track">View your request without an account</Link></p></div>;
}
