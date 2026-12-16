export type Offer = {
  id: string;
  request_id: string;
  handyman_id: string;
  handyman_name?: string;
  price_cents: number;
  price_max_cents: number;
  scope: string;
  materials: string;
  exclusions: string;
  appointment_at: string | null;
  expires_at: string;
};
export type Booking = {
  id: string;
  offer_id: string;
  request_id: string;
  handyman_id: string;
  status: string;
  payment_status: string;
  confirmed_at: string | null;
  appointment_at: string | null;
  refund_status: string | null;
  refund_reason: string | null;
  refund_decision: string | null;
  cancellation_reason: string | null;
};
export type BookingEvent = {
  actor: string;
  action: string;
  details: { reason?: string; appointment_at?: string };
  created_at: string;
};
export type Contact = {
  name?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  address?: string;
};
export type Repair = {
  id?: string;
  title: string;
  description: string;
  zip: string;
  media_urls?: string[];
};
export const dollars = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
export const when = (value: string | null) => value ?
  new Date(value).toLocaleString("en-US", {
    timeZone: "America/New_York",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " ET" : "Arrange in booking messages";

export const offerRange = (offer: {price_cents:number;price_max_cents?:number}) => dollars(offer.price_cents) + "–" + dollars(offer.price_max_cents ?? offer.price_cents);
