"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => { if (!headerRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  const handymanArea = pathname.startsWith("/handyman") || pathname.startsWith("/repair-jobs") || pathname.startsWith("/admin");
  const [signedIn, setSignedIn] = useState(false);
  const [sessionKnown, setSessionKnown] = useState(false);
  const accountMenu = handymanArea && signedIn;
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({data}) => { if(active) { setSignedIn(!!data.session); setSessionKnown(true); } }).catch(() => { if(active) setSessionKnown(true); });
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event, session) => {
      if(active) { setSignedIn(!!session); setSessionKnown(true); }
      // Also clear private page contents when another tab signs this browser out.
      if(event === "SIGNED_OUT" && handymanArea) window.location.replace("/handyman?view=login#account");
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [handymanArea]);
  async function signOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      const {error} = await supabase.auth.signOut({scope:"local"});
      if(error) throw error;
      window.location.replace("/handyman?view=login#account");
    } catch {
      setSignOutError("Couldn’t sign out. Please try again.");
      setSigningOut(false);
    }
  }
  return <header ref={headerRef} className="site-header" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false);}} onKeyDown={e => { if (e.key === "Escape" && open) { e.preventDefault();setOpen(false);menuRef.current?.focus(); } }}>
    <div className="site-nav shell">
      <Link href={accountMenu ? "/handyman/dashboard" : "/"} className="brand" aria-label={accountMenu ? "NotDIY handyman dashboard" : "NotDIY home"} onClick={() => setOpen(false)}><img src="/notdiy-logo.svg" alt="notDIY" width="142" height="40" /></Link>
      <button ref={menuRef} className="menu-toggle" type="button" aria-expanded={open} aria-controls="main-navigation" onClick={() => setOpen(!open)}>{open ? "Close" : "Menu"}<span aria-hidden="true">{open ? "×" : "☰"}</span></button>
      <nav id="main-navigation" className={`site-links ${open ? "is-open" : ""}`} aria-label={accountMenu ? "Handyman account navigation" : "Main navigation"} aria-busy={handymanArea && !sessionKnown}>
        {handymanArea && !sessionKnown ? <span className="nav-loading">Loading account…</span> : accountMenu ? <>
          <Link href="/repair-jobs" aria-current={pathname.startsWith("/repair-jobs") ? "page" : undefined} onClick={() => setOpen(false)}>Find jobs</Link>
          <Link href="/handyman/dashboard" aria-current={pathname === "/handyman/dashboard" ? "page" : undefined} onClick={() => setOpen(false)}>My bookings</Link>
          <Link href="/handyman/billing" aria-current={pathname === "/handyman/billing" ? "page" : undefined} onClick={() => setOpen(false)}>Settings</Link>
          <Link href="/handyman/guide" aria-current={pathname === "/handyman/guide" ? "page" : undefined} onClick={() => setOpen(false)}>How it works</Link>
          <button className="signout-button" type="button" disabled={signingOut} onClick={signOut}>{signingOut ? "Signing out…" : "Sign out"}</button>
        </> : <>
          <Link href="/#how-it-works" onClick={() => setOpen(false)}>How it works</Link>
          <Link href="/track" aria-current={pathname === "/track" ? "page" : undefined} onClick={() => setOpen(false)}>My request</Link>
          <Link href="/request" className="button button-small" onClick={() => setOpen(false)}>Post a repair<span aria-hidden="true">→</span></Link>
        </>}
      </nav>
    </div>
    {signOutError && <p className="shell signout-error" role="alert">{signOutError}</p>}
  </header>;
}
