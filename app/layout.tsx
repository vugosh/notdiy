import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import Link from "next/link";
import { bookingsOpen } from "@/lib/launch-status";
import SiteHeader from "@/components/SiteHeader";

export const metadata = {
  title: "NotDIY | Small home repairs in Philadelphia",
  description: "Describe your small home repair, compare up to three handyman estimates, and pay your handyman directly. Philadelphia and nearby suburbs.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const open = bookingsOpen();
  return <html lang="en"><body>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <SiteHeader openForBookings={open} />
    {process.env.VERCEL_ENV === "preview" && <div className="launch-banner"><div className="shell"><p><strong>Test site.</strong> Sandbox bookings and cards only. No real repairs or payments.</p></div></div>}
    {!open && <div className="launch-banner"><div className="shell"><span className="status-dot" aria-hidden="true" /><p><strong>Philadelphia, we’re getting ready.</strong> Repair requests and bookings open soon.</p></div></div>}
    <main id="main-content" tabIndex={-1}>{children}</main>
    <footer className="site-footer"><div className="shell footer-grid">
      <div><Link href="/" className="brand"><img src="/notdiy-logo.svg" alt="notDIY" width="142" height="40" /></Link><p>Small repairs. Local help.<br />Philadelphia and nearby suburbs.</p></div>
      <div><h2>For your home</h2><Link href="/request">Post a repair</Link><Link href="/track">View my request</Link><Link href="/#how-it-works">How it works</Link></div>
      <div><h2>Useful information</h2><Link href="/booking-policy">Booking & cancellation policy</Link><Link href="/handyman">For handymen</Link></div>
      <div><h2>Need a hand?</h2><p>Questions about a request<br />or your account?</p><a href="mailto:vugosh@gmail.com">Email NotDIY support <span aria-hidden="true">↗</span></a></div>
    </div><div className="shell footer-bottom"><span>© {new Date().getFullYear()} NotDIY</span><span>Customers pay their handyman directly.</span></div></footer>
  </body></html>;
}
