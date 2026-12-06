"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export default function SiteHeader({ openForBookings }: { openForBookings: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return <header className="site-header" onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>
    <div className="site-nav shell">
      <Link href="/" className="brand" aria-label="NotDIY home" onClick={() => setOpen(false)}><img src="/notdiy-logo.svg" alt="notDIY" width="142" height="40" /></Link>
      <button className="menu-toggle" type="button" aria-expanded={open} aria-controls="main-navigation" onClick={() => setOpen(!open)}>{open ? "Close" : "Menu"}<span aria-hidden="true">{open ? "×" : "☰"}</span></button>
      <nav id="main-navigation" className={`site-links ${open ? "is-open" : ""}`} aria-label="Main navigation">
        <Link href="/#how-it-works" onClick={() => setOpen(false)}>How it works</Link>
        <Link href="/track" aria-current={pathname === "/track" ? "page" : undefined} onClick={() => setOpen(false)}>My request</Link>
        <Link href="/#for-handymen" onClick={() => setOpen(false)}>For handymen</Link>
        <Link href="/handyman/login" aria-current={pathname === "/handyman/login" ? "page" : undefined} onClick={() => setOpen(false)}>Sign in</Link>
        <Link href={openForBookings ? "/request" : "/handyman/signup"} className="button button-small" onClick={() => setOpen(false)}>{openForBookings ? "Post a repair" : "Join as a handyman"}<span aria-hidden="true">↗</span></Link>
      </nav>
    </div>
  </header>;
}
