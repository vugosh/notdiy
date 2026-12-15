"use client";
import {offerTimes} from "@/lib/appointment-time";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Dialog from "@/components/Dialog";
import Map, { Marker } from "react-map-gl/mapbox";
import { marketplace } from "@/lib/marketplace-client";
type Job = {
  id: string;
  title: string;
  description: string;
  zip: string;
  distance_miles: number;
  public_lat: number;
  public_lng: number;
  media_urls: string[];
};
export default function Jobs() {
  const offerError=useRef<HTMLParagraphElement>(null);
  const [zip, setZip] = useState("19128"),
    [radius, setRadius] = useState(10),
    [jobs, setJobs] = useState<Job[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false),
    [selected, setSelected] = useState<Job | null>(null),
    [sent, setSent] = useState<string[]>([]);
  const [price, setPrice] = useState(""),
    [priceMax, setPriceMax] = useState(""),
    [scope, setScope] = useState(""),
    [materials, setMaterials] = useState(""),
    [exclusions, setExclusions] = useState(""),
    [appointment, setAppointment] = useState(""),
    [expiry, setExpiry] = useState("");
  useEffect(()=>{if(selected&&message){offerError.current?.focus();offerError.current?.scrollIntoView({block:"nearest"});}},[selected,message]);
  useEffect(() => {
    marketplace("billing")
      .then((b) => setReady(b.ready))
      .catch((e) => setMessage(e.message));
    marketplace("dashboard")
      .then((d) =>
        setSent(
          d.items.map(
            (i: { offer: { request_id: string } }) => i.offer.request_id,
          ),
        ),
      )
      .catch(() => {});
  }, []);
  async function search(lat?: number, lng?: number) {
    setBusy(true);
    setMessage("");
    try {
      if (lat === undefined) {
        const r = await fetch(
          "/api/geocode?zip=" +
            encodeURIComponent(zip) +
            "&q=" +
            encodeURIComponent(zip),
        );
        const geo = await r.json();
        if (!r.ok) throw new Error(geo.error || "ZIP not found");
        lat = geo.lat;
        lng = geo.lng;
      }
      const r = await marketplace("browse", { lat, lng, radius });
      setJobs(r.jobs);
      if (!r.jobs.length)
        setMessage(
          "No matching repairs right now. Try a nearby ZIP or check again later.",
        );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }
  async function offer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    const form=new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const times=offerTimes(String(form.get("appointment_at")||""),String(form.get("expires_at")||""));
      await marketplace("offer", {
        request_id: selected.id,
        price_cents: Math.round(Number(price) * 100),
        price_max_cents: Math.round(Number(priceMax) * 100),
        scope,
        materials,
        exclusions,
        ...times,
      });
      setSent((s) => [...s, selected.id]);
      setSelected(null);
      setMessage(
        "Offer sent for free. Your card will be charged $10 only if the customer selects you.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not send offer");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nd">
      <p className="eyebrow">For handymen</p><h1>Find a small job nearby</h1>
      <p>Search by ZIP code and travel distance. Send estimates for free; pay $10 only when a customer selects you.</p>

      {!ready && (
        <p className="nd-notice">
          Add a payment card and accept the booking fee before offering.{" "}
          <Link href="/handyman/billing">Set up your card</Link>
        </p>
      )}
      <form
        className="nd-card search-form"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <label>
          ZIP code
          <input
            required
            pattern="[0-9]{5}"
            inputMode="numeric"
            maxLength={5}
            autoComplete="postal-code"
            value={zip}
            onChange={(e) => setZip(e.target.value)}
          />
        </label>
        <label>
          Travel radius
          <select
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
          >
            {[5, 10, 15, 25].map((n) => (
              <option key={n} value={n}>
                {n} miles
              </option>
            ))}
          </select>
        </label>
        <div className="nd-actions">
          <button disabled={busy}>{busy ? "Searching…" : "Search jobs"}</button>
          <button
            disabled={busy}
            type="button"
            onClick={() =>
              navigator.geolocation.getCurrentPosition(
                (p) => search(p.coords.latitude, p.coords.longitude),
                () =>
                  setMessage("Location unavailable. Please use a ZIP code."),
              )
            }
          >
            Use my location
          </button>
        </div>
      </form>
      {message && (
        <p role="status" className="nd-notice">
          {message}
        </p>
      )}
      {process.env.NEXT_PUBLIC_MAPBOX_TOKEN && jobs.length > 0 && (
        <div style={{ height: 280, margin: "20px 0" }}>
          <Map
            mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
            initialViewState={{
              latitude: jobs[0].public_lat,
              longitude: jobs[0].public_lng,
              zoom: 11,
            }}
            mapStyle="mapbox://styles/mapbox/streets-v12"
          >
            {jobs.map((j) => (
              <Marker
                key={j.id}
                latitude={j.public_lat}
                longitude={j.public_lng}
              >
                <span aria-label="Approximate job location">📍</span>
              </Marker>
            ))}
          </Map>
        </div>
      )}
      {jobs.map((j) => (
        <article className="nd-card" key={j.id}>
          <h2>{j.title}</h2>
          <p>
            ZIP {j.zip} · Approximately {j.distance_miles.toFixed(1)} miles away
          </p>
          <p>{j.description}</p>
          <p>
            Exact address and contact details stay private until selection and
            fee payment.
          </p>
          {j.media_urls?.map((url, i) => (
            <p key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                View repair photo/video {i + 1}
              </a>
            </p>
          ))}
          <button
            disabled={!ready || busy || sent.includes(j.id)}
            onClick={() => {
              setSelected(j);
              setMessage("");
              setPrice("");
              setPriceMax("");
              setScope("");
              setMaterials("");
              setExclusions("");
              setAppointment("");
              setExpiry("");
            }}
          >
            {sent.includes(j.id) ? "Offer already sent" : "Make a free offer"}
          </button>
        </article>
      ))}
      {selected && (
        <Dialog title={"Your estimate: " + selected.title} onClose={() => setSelected(null)}>
          <p>Be clear about what you can do and what the price range includes. The customer will compare your estimate with up to two others.</p>
          {message && <p ref={offerError} tabIndex={-1} className="nd-notice" role="alert">{message}</p>}
          <form onSubmit={offer}>
            <label>
              Estimated minimum ($)
              <input
                required
                type="number"
                min="10"
                max="10000"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <label>
              Estimated maximum ($)
              <input required type="number" min={price || "10"} max="10000" step="0.01" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />
            </label>
            <p>Give a realistic range based on the posted details. After the on-site inspection, agree on an exact price close to that range before starting work. Explain any increase and get customer approval.</p>
            <label>
              What work is included?
              <textarea
                required
                minLength={10}
                maxLength={4000}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              />
            </label>
            <label>
              Are materials included?
              <textarea
                required
                maxLength={2000}
                value={materials}
                onChange={(e) => setMaterials(e.target.value)}
              />
            </label>
            <label>
              What isn’t included?
              <textarea
                maxLength={2000}
                value={exclusions}
                onChange={(e) => setExclusions(e.target.value)}
              />
            </label>
            <label>
              Appointment (your local time)
              <input
                required
                type="datetime-local"
                name="appointment_at"
                value={appointment}
                onChange={(e) => setAppointment(e.target.value)}
                onInput={(e) => setAppointment(e.currentTarget.value)}
              />
            </label>
            <label>
              Accept this estimate by
              <input
                required
                type="datetime-local"
                name="expires_at"
                max={appointment || undefined}
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
                onInput={(e) => setExpiry(e.currentTarget.value)}
              />
            </label>
            <div className="nd-notice">
              Offers are free. If selected, NotDIY charges you $10 regardless of your estimate. The customer pays you directly at the agreed final price. Cancellation does not automatically qualify for a refund.
            </div>
            <div className="nd-actions">
              <button disabled={busy}>
                {busy ? "Sending…" : "Send offer for free"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setSelected(null)}
              >
                Go back
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
