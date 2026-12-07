export type PaymentMode = "test" | "live";

// Deployment decides the data partition; a key change cannot expose sandbox records.
export function paymentMode(env = process.env): PaymentMode {
  return env.VERCEL_ENV === "production" ? "live" : "test";
}
export function assertPaymentMode(live: boolean, env = process.env) {
  if (live !== (paymentMode(env) === "live"))
    throw new Error("Payment environment mismatch");
}

export function secretKeyMode(key: string): PaymentMode | null {
  const match = /^(?:sk|rk)_(live|test)_/.exec(key);
  return match ? match[1] as PaymentMode : null;
}
