import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css"; // ✅ Mapbox üçün əlavə etdik
import Link from "next/link";
import { bookingsOpen } from "@/lib/launch-status";

export const metadata = {
  title: "NotDIY | Small home repairs in Philadelphia",
  description: "Describe your small home repair, compare free handyman estimates, and pay your handyman directly. Serving Philadelphia and nearby communities.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Arial, sans-serif" }}>
        {/* HEADER */}
        <header
          style={{
            position: "sticky",
            top: 0,
            left: 0,
            right: 0,
            backgroundColor: "#fff",
            borderBottom: "1px solid #eee",
            padding: "14px 24px",
            paddingTop: "calc(14px + env(safe-area-inset-top))",
            zIndex: 50,
          }}
        >
          <nav
            style={{
              maxWidth: "1100px",
              margin: "0 auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            {/* LOGO */}
            <a href="/" style={{ display: "inline-block", flex: "0 0 auto" }}>
              <img
                src="/notdiy-logo.svg"
                alt="notDIY"
                style={{
                  height: "42px",
                  cursor: "pointer",
                  display: "block",
                }}
              />
            </a>

            {/* MENU BUTTONS */}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: "10px",
                flex: "1 1 auto",
                flexWrap: "wrap",
              }}
            >
              <a
                href="/#how-it-works"
                style={{ textDecoration: "none", color: "#000" }}
              >
                <button style={menuBtn}>How it works</button>
              </a>

              <Link
                href="/handyman/signup"
                style={{ textDecoration: "none", color: "#000" }}
              >
                <button style={menuBtn}>Become a Handyman</button>
              </Link>

              <Link
                href="/handyman/login"
                style={{ textDecoration: "none", color: "#000" }}
              >
                <button style={menuBtn}>Handyman Login</button>
              </Link>
            </div>
          </nav>
        </header>

        {/* PAGE CONTENT */}
        <main style={{ paddingTop: "24px" }}>
          {!bookingsOpen() && <div className="nd nd-notice" role="status">NotDIY is preparing to launch in Philadelphia and nearby communities. Registration is open; repair requests and bookings are not open yet.</div>}
          {children}
        </main>
        <footer
          className="nd"
          style={{ borderTop: "1px solid #eee", paddingTop: 24 }}
        >
          <Link href="/booking-policy">
            Booking fees, cancellation and refund policy
          </Link>
          <p>Small home repairs in Philadelphia and nearby communities.</p>
          <p>Questions? <a href="mailto:vugosh@gmail.com">Contact NotDIY support</a></p>
        </footer>
      </body>
    </html>
  );
}

const menuBtn: React.CSSProperties = {
  padding: "8px 14px",
  border: "1px solid #000",
  background: "#fff",
  cursor: "pointer",
  color: "#000",
  WebkitAppearance: "none",
  appearance: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const ctaBtn: React.CSSProperties = {
  padding: "8px 16px",
  border: "2px solid #000",
  background: "#000",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 600,
};
