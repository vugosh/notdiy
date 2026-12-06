export const dynamic = "force-dynamic";

import RequestClient from "./RequestClient";
import { bookingsOpen } from "@/lib/launch-status";

export default function Page() {
  if (!bookingsOpen()) return <div className="nd"><h1>Repair requests open soon</h1><p>We are preparing NotDIY for launch. You can explore how it works or register as a handyman while bookings are closed.</p></div>;
  return <RequestClient />;
}
