export function bookingsOpen(env = process.env) {
  if (env.BOOKING_FEES_ENABLED !== "true") return false;
  if (env.VERCEL_ENV !== "production") return true;
  return Boolean(env.STRIPE_SECRET_KEY?.startsWith("sk_live_") && env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_live_"));
}
