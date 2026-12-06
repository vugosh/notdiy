export const dynamic = "force-dynamic";

import RequestClient from "./RequestClient";
import { bookingsOpen } from "@/lib/launch-status";

export default function Page() {
  if (!bookingsOpen()) return <div className="nd" style={{maxWidth:760}}><p className="eyebrow">Philadelphia & nearby suburbs</p><h1>A little help is on its way.</h1><p>We’re getting NotDIY ready for your small home repairs. Requests and bookings aren’t open just yet.</p><div className="nd-card"><h2>Here’s how it will work</h2><p>Describe the problem, add a photo or video, and compare up to three estimates from local handymen. There’s no need to name a price, and customers pay NotDIY nothing.</p><div className="nd-actions"><a className="button" href="/#how-it-works">See how it works →</a><a href="/track">View an existing request</a></div></div><p>Are you a handyman? <a href="/handyman/signup">Join before launch.</a></p></div>;
  return <RequestClient />;
}
