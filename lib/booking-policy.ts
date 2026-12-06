export const FEE_CENTS = 1000;
export const POLICY_VERSION = "2026-12-06";
export const REFUND_REASONS = [
  "Invalid or fraudulent request",
  "Duplicate request",
  "Customer did not attend or provide access",
  "Materially inaccurate job description",
  "Unforeseen safety issue",
  "Appeal a refund decision",
] as const;
export function contactUnlocked(
  booking: { confirmed_at?: string | null; payment_status?: string } | null,
) {
  return Boolean(booking?.confirmed_at && booking.payment_status === "paid");
}
export function validOffer(data: Record<string, unknown>) {
  const appointment = Date.parse(String(data.appointment_at));
  const expiry = Date.parse(String(data.expires_at));
  return (
    Number.isSafeInteger(data.price_cents) &&
    Number(data.price_cents) >= FEE_CENTS &&
    Number(data.price_cents) <= 1000000 &&
    Number.isSafeInteger(data.price_max_cents) &&
    Number(data.price_max_cents) >= Number(data.price_cents) &&
    Number(data.price_max_cents) <= 1000000 &&
    typeof data.scope === "string" &&
    data.scope.trim().length >= 10 &&
    data.scope.length <= 4000 &&
    typeof data.materials === "string" &&
    data.materials.trim().length > 0 &&
    data.materials.length <= 2000 &&
    typeof data.exclusions === "string" &&
    data.exclusions.length <= 2000 &&
    appointment > Date.now() &&
    expiry > Date.now() &&
    expiry <= appointment
  );
}
