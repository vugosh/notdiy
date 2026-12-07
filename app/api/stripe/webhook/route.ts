import {paymentMode,assertPaymentMode} from "@/lib/payment-mode";
import {deliverNotifications} from "@/lib/notifications";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import {
  database,
  payments,
  result,
  reconcilePayment,
  bookingAction,
} from "@/lib/marketplace-server";
export const runtime = "nodejs";
export async function POST(req: Request) {
  let event: Stripe.Event;
  try {
    const signature = req.headers.get("stripe-signature");
    if (!signature)
      return NextResponse.json({ error: "Missing signature" }, { status: 400 });
    event = payments().webhooks.constructEvent(
      await req.text(),
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  try {
    assertPaymentMode(event.livemode);
    if (event.type === "payment_intent.succeeded")
      await reconcilePayment(event.data.object as Stripe.PaymentIntent);
    if (event.type === "refund.updated" || event.type === "refund.created") {
      const refund = event.data.object as Stripe.Refund;
      if (refund.status === "succeeded" && refund.metadata?.booking_id) {
        const b = result(
          await database()
            .from("nd_bookings")
            .select("*").eq("payment_mode",paymentMode())
            .eq("id", refund.metadata.booking_id)
            .single(),
        );
        if (
          b.payment_status === "refund_pending" &&
          b.payment_intent_id === refund.payment_intent &&
          refund.amount === 1000
        )
          await bookingAction(b.id, "system", "refunded", {
            refund_id: refund.id,
          });
      }
    }
    await deliverNotifications();
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(
      "Booking webhook failed",
      error instanceof Error ? error.message : "Unknown",
    );
    return NextResponse.json(
      { error: "Please retry delivery" },
      { status: 500 },
    );
  }
}
