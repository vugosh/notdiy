"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export default function HandymanSignupPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>("");
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            phone: phone,
            role: "handyman", // istəsən saxla, gələcəkdə işə yarayır
          },
        },
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      if (!data.user) {
        setMessage("Signup could not be completed. Please try again.");
        return;
      }

      // ✅ Əgər session varsa (email confirmation OFF) -> user artıq authenticated-dir
      // Bu halda handyman_profiles cədvəlinə dərhal yazmaq olar.
      if (data.session) {
        const { error: profileError } = await supabase
          .from("handyman_profiles")
          .upsert(
            {
              id: data.user.id,
              full_name: fullName,
              phone: phone,
            },
            { onConflict: "id" },
          );

        if (profileError) {
          console.log("handyman_profiles upsert error:", profileError);
          setMessage(
            "Your account was created. Sign in to finish your profile.",
          );
          // Yenə də login səhifəsinə göndərək
          setTimeout(() => router.push("/handyman/login"), 1500);
          return;
        }

        setMessage("Account created. Redirecting to sign in…");
        setTimeout(() => router.push("/handyman/login"), 1200);
        return;
      }

      setAwaitingConfirmation(true);
      // ✅ Email confirmation ON olduqda session olmur.
      // Bu halda profil insert-i RLS səbəbindən client-dən çox vaxt alınmır.
      setMessage(
        "Check your email to confirm your account, then sign in and add your payment card.",
      );

    } catch (err: any) {
      setMessage(err?.message ?? "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return <div className="nd auth-page"><p className="eyebrow">For handymen</p><h1>Put your skills to work.</h1><p className="auth-intro">Create your free account to find small repair jobs in Philadelphia and nearby suburbs.</p><div className="nd-notice"><strong>Free offers. $10 only when selected.</strong><p>No charge to join or send estimates. Customers pay you directly for the repair.</p></div>{awaitingConfirmation ? <div className="nd-card" role="status"><span className="status-pill">One more step</span><h2>Check your email</h2><p>We’ve sent a confirmation link to <strong>{email}</strong>. Open the link to confirm your account, then sign in.</p><p className="field-hint">Check your spam folder if you don’t see it. Use the most recent email and keep the link private.</p><Link className="button" href="/handyman/login">Go to sign in →</Link></div> : <form className="nd-card" onSubmit={handleSignup}><label htmlFor="signup-name">Full name<input id="signup-name" autoComplete="name" required value={fullName} onChange={e=>setFullName(e.target.value)} disabled={loading}/></label><label htmlFor="signup-phone">Phone number <span className="field-hint">Optional</span><input id="signup-phone" type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} disabled={loading}/></label><label htmlFor="signup-email">Email address<input id="signup-email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" disabled={loading}/></label><label htmlFor="signup-password">Create a password<input id="signup-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} disabled={loading}/><span className="field-hint">Use at least 8 characters.</span></label><button type="submit" disabled={loading}>{loading?"Creating your account…":"Create free account"}<span aria-hidden="true">→</span></button>{message&&<p role="status" className="nd-notice">{message}</p>}<p className="field-hint" style={{marginTop:16}}>After confirming your email, sign in to add your repair skills, service ZIP codes, and a payment card. <Link href="/booking-policy">Read the fee and refund policy.</Link></p></form>}<p className="form-bottom">Already have an account? <Link href="/handyman/login">Sign in</Link></p></div>;
}
