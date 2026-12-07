export function bookingsOpen(env = process.env) {
  if (env.BOOKING_FEES_ENABLED !== "true") return false;
  if (env.VERCEL_ENV !== "production") return true;
  return Boolean(/^(?:sk|rk)_live_/.test(env.STRIPE_SECRET_KEY || "") && env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_live_") && env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_"));
}

// Posting and tracking do not depend on Stripe. Only fee-related actions do.
export function marketplaceActionOpen(action: string, env = process.env) {
  return !["setup_card", "offer", "select", "payment_recovery"].includes(action) || bookingsOpen(env);
}
