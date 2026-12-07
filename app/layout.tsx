import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata = {
  title: "NotDIY | Small home repairs in Philadelphia",
  description: "Describe your small home repair, compare up to three handyman estimates, and pay your handyman directly. Philadelphia and nearby suburbs.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <SiteHeader />
    {process.env.VERCEL_ENV === "preview" && <div className="launch-banner"><div className="shell"><p><strong>Test site.</strong> Sandbox bookings and cards only. No real repairs or payments.</p></div></div>}
    <main id="main-content" tabIndex={-1}>{children}</main>
    <SiteFooter year={new Date().getFullYear()} />
  </body></html>;
}
