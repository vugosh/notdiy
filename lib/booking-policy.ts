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
  const notes = data.notes ?? "";
  return Number.isSafeInteger(data.price_cents) && Number(data.price_cents) >= FEE_CENTS && Number(data.price_cents) <= 1000000 &&
    Number.isSafeInteger(data.price_max_cents) && Number(data.price_max_cents) >= Number(data.price_cents) && Number(data.price_max_cents) <= 1000000 &&
    typeof notes === "string" && notes.length <= 4000 && !containsContactDetails(notes);
}
export function containsContactDetails(value: string) {
  return /[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|www\.|(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/i.test(value);
}
