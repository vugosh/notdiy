export const dynamic = "force-dynamic";

import RequestClient from "./RequestClient";
import { bookingsOpen } from "@/lib/launch-status";

export default function Page() {
  return <RequestClient openForBookings={bookingsOpen()} />;
}
