import {paymentMode,assertPaymentMode} from "./payment-mode";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { createHmac } from "node:crypto";
import { FEE_CENTS } from "./booking-policy";
import { bookingsOpen } from "./launch-status";
export function database() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export function payments() {
  const key = process.env.STRIPE_SECRET_KEY || "";
  assertPaymentMode(key.startsWith("sk_live_"));
  if (!key.startsWith(paymentMode() === "live" ? "sk_live_" : "sk_test_")) throw new Error("Payment configuration unavailable");
  return new Stripe(key);
}
export function siteUrl() {
  const preview=process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_URL;
  const url = new URL(preview?'https://'+preview:process.env.NEXT_PUBLIC_SITE_URL!);
  if (url.protocol !== "https:" && url.hostname !== "localhost")
    throw new Error("Invalid site URL");
  return url.origin;
}
export function result<T>(value: {
  data: T;
  error: { message: string } | null;
}): NonNullable<T> {
  if (value.error) throw new Error(value.error.message);
  return value.data as NonNullable<T>;
}
export function optionalResult<T>(value: {
  data: T;
  error: { message: string } | null;
}): T {
  if (value.error) throw new Error(value.error.message);
  return value.data;
}
export async function authenticated(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) throw new Error("Please sign in.");
  const { data, error } = await database().auth.getUser(token);
  if (error || !data.user) throw new Error("Please sign in.");
  return data.user;
}
export async function customerRequest(
  req: Request,
  body: Record<string, unknown>,
) {
  const db = database();
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  const tracking = String(body.tracking_number || "").trim();
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  // A durable limiter is applied before every tracking lookup, including successful ones.
  for (const key of ["ip:" + ip, "account:" + email]) {
    const hashed = createHmac("sha256", secret).update(key).digest("hex");
    if (!result(await db.rpc("nd_rate_limit", { p_key: hashed })))
      throw new Error("Too many attempts. Please try again in 15 minutes.");
  }
  if (!email || !tracking || tracking.length > 100)
    throw new Error("Enter your email and tracking number.");
  const row = optionalResult(
    await db
      .from("requests")
      .select("*")
      .ilike("email", email.replaceAll("%", "\\%").replaceAll("_", "\\_"))
      .eq("tracking_number", tracking)
      .eq("nd_environment", paymentMode())
      .maybeSingle(),
  );
  if (!row) throw new Error("No matching request found.");
  return row;
}
export async function bookingAction(
  id: string,
  actor: string,
  action: string,
  data: Record<string, unknown> = {},
) {
  result(await database().from('nd_bookings').select('id').eq("payment_mode",paymentMode()).eq('id',id).single());
  const updated=result(await database().rpc('nd_booking_action',{p_id:id,p_actor:actor,p_action:action,p_data:data}));
  try{const {deliverNotifications}=await import('./notifications');await deliverNotifications(id);}catch{ /* Outbox remains available to retry. */ }
  return updated;
}
export async function refundBooking(id: string) {
  const db = database();
  const stripe = payments();
  const b = result(
    await db.from("nd_bookings").select("*").eq("payment_mode",paymentMode()).eq("id", id).single(),
  );
  if (b.payment_status === "refunded") return b;
  if (b.payment_status !== "refund_pending" || !b.payment_intent_id) return b;
  const refund = await stripe.refunds.create(
    {
      payment_intent: b.payment_intent_id,
      amount: FEE_CENTS,
      metadata: { booking_id: b.id },
    },
    { idempotencyKey: "nd-refund-" + b.id },
  );
  if (refund.status === "succeeded")
    return bookingAction(id, "system", "refunded", { refund_id: refund.id });
  result(
    await db.from("nd_bookings").update({ refund_id: refund.id }).eq("id", id),
  );
  return b;
}
export async function reconcilePayment(intent: Stripe.PaymentIntent) {
  assertPaymentMode(intent.livemode);
  const id = intent.metadata.booking_id;
  if (
    intent.metadata.purpose !== "booking_fee" ||
    !id ||
    intent.amount !== FEE_CENTS ||
    intent.currency !== "usd" ||
    intent.status !== "succeeded"
  )
    return;
  const db = database();
  const b = result(
    await db.from("nd_bookings").select("*").eq("payment_mode",paymentMode()).eq("id", id).single(),
  );
  if (b.payment_intent_id !== intent.id)
    throw new Error("Payment does not match booking");
  const billing = result(
    await db
      .from("nd_billing")
      .select("stripe_customer_id").eq("payment_mode",paymentMode())
      .eq("handyman_id", b.handyman_id)
      .single(),
  );
  if (intent.customer !== billing.stripe_customer_id)
    throw new Error("Payment customer mismatch");
  const updated = await bookingAction(id, "system", "payment_succeeded", {
    payment_intent_id: intent.id,
  });
  if (updated.payment_status === "refund_pending") await refundBooking(id);
}
export async function chargeBooking(id: string) {
  if (!bookingsOpen())
    throw new Error("Booking fee payments are not enabled yet.");
  const db = database();
  const stripe = payments();
  const b = result(
    await db.from("nd_bookings").select("*").eq("payment_mode",paymentMode()).eq("id", id).single(),
  );
  if (b.status !== "pending_payment") return b;
  const billing = result(
    await db
      .from("nd_billing")
      .select("*").eq("payment_mode",paymentMode())
      .eq("handyman_id", b.handyman_id)
      .single(),
  );
  if (!billing.payment_method_id || !billing.stripe_customer_id)
    throw new Error("Handyman needs to update their payment card.");
  let intent: Stripe.PaymentIntent;
  if (b.payment_intent_id)
    intent = await stripe.paymentIntents.retrieve(b.payment_intent_id);
  else {
    // Persist the intent before confirmation. Retries use the same intent and idempotency key.
    const owner = await db.auth.admin.getUserById(b.handyman_id);
    intent = await stripe.paymentIntents.create(
      {
        receipt_email: owner.data.user?.email,
        amount: FEE_CENTS,
        currency: "usd",
        customer: billing.stripe_customer_id,
        payment_method: billing.payment_method_id,
        metadata: { purpose: "booking_fee", booking_id: b.id },
        description: "NotDIY $10 confirmed introduction",
      },
      { idempotencyKey: "nd-booking-" + b.id },
    );
    result(
      await db
        .from("nd_bookings")
        .update({ payment_intent_id: intent.id })
        .eq("id", id),
    );
  }
  // Recheck cancellation immediately before requesting a charge; webhook compensates any remaining race.
  const current = result(
    await db.from("nd_bookings").select("status").eq("payment_mode",paymentMode()).eq("id", id).single(),
  );
  if (current.status !== "pending_payment") return current;
  if (intent.status === "requires_confirmation") {
    try {
      intent = await stripe.paymentIntents.confirm(
        intent.id,
        { off_session: true },
        { idempotencyKey: "nd-confirm-" + b.id },
      );
    } catch {
      intent = await stripe.paymentIntents.retrieve(intent.id);
    }
  }
  await reconcilePayment(intent);
  return result(await db.from("nd_bookings").select("*").eq("payment_mode",paymentMode()).eq("id", id).single());
}

export async function expirePendingBooking(id: string) {
  const db = database();
  const b = result(
    await db.from("nd_bookings").select("*").eq("payment_mode",paymentMode()).eq("id", id).single(),
  );
  if (
    b.status !== "pending_payment" ||
    Date.now() - Date.parse(b.created_at) < 30 * 60 * 1000
  )
    return;
  if (b.payment_intent_id) {
    const intent = await payments().paymentIntents.retrieve(
      b.payment_intent_id,
    );
    if (intent.status === "succeeded") {
      await reconcilePayment(intent);
      return;
    }
    if (intent.status === "processing") return;
    if (intent.status !== "canceled")
      await payments().paymentIntents.cancel(intent.id);
  }
  await bookingAction(id, "system", "cancel", {
    reason:
      "Payment confirmation expired after 30 minutes. No introduction fee retained.",
  });
}
