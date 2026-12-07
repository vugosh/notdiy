"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function SiteFooter({year}:{year:number}) {
  const pathname = usePathname();
  const handymanArea = pathname.startsWith("/handyman") || pathname.startsWith("/repair-jobs") || pathname.startsWith("/admin");
  return <footer className="site-footer"><div className="shell footer-grid">
    <div><Link href="/" className="brand"><img src="/notdiy-logo.svg" alt="notDIY" width="142" height="40" /></Link><p>Small repairs. Local help.<br /> Philadelphia and nearby suburbs.</p></div>
    {handymanArea ? <>
      <div><h2>Your workspace</h2><Link href="/repair-jobs">Find jobs</Link><Link href="/handyman/dashboard">My bookings</Link><Link href="/handyman/billing">Settings</Link></div>
      <div><h2>Handyman help</h2><Link href="/handyman/guide">How it works</Link><Link href="/booking-policy">Fees & refunds</Link></div>
    </> : <>
      <div><h2>For your home</h2><Link href="/request">Post a repair</Link><Link href="/track">View my request</Link><Link href="/#how-it-works">How it works</Link><Link href="/booking-policy">Booking & cancellation policy</Link></div>
      <div><h2>For handymen</h2><p>Help with small repairs nearby.</p><Link href="/handyman">How it works, join or sign in →</Link></div>
    </>}
    <div><h2>Need a hand?</h2><p>Questions about a request<br />or your account?</p><a href="mailto:vugosh@gmail.com">Email NotDIY support <span aria-hidden="true">↗</span></a></div>
  </div><div className="shell footer-bottom"><span>© {year} NotDIY</span><span>Customers pay their handyman directly.</span></div></footer>;
}
