"use client";

export const dynamic = "force-dynamic";

import {requestAccessPath} from "@/lib/request-access";
import { marketplace } from "@/lib/marketplace-client";
import { supabase } from "@/lib/supabaseClient";

import {
  useMemo,
  useRef,
  useState,
  useEffect,
  type FormEvent,
  type ChangeEvent,
} from "react";

export default function RequestPage({ openForBookings }: { openForBookings: boolean }) {

  // FILE LIMITS (per file)
  const MAX_MB = 50;
  const MAX_BYTES = MAX_MB * 1024 * 1024;

  // STORAGE BUCKET
  const BUCKET = "request-media";

  // MEDIA STATE (photo+video together)
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [mediaError, setMediaError] = useState<string>("");

  const [formError, setFormError] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [accessLink,setAccessLink]=useState("");
  const [copied, setCopied] = useState(false);
  const mediaInput = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (formError) { errorRef.current?.focus();errorRef.current?.scrollIntoView({block:"center",behavior:"auto"}); }
  }, [formError]);
  function removeMedia(index:number) {
    const remaining=mediaFiles.filter((_,i)=>i!==index);
    setMediaFiles(remaining);setMediaError("");setUploadNote("");
    if(mediaInput.current) {
      if(!remaining.length)mediaInput.current.value="";
      else {const transfer=new DataTransfer();remaining.forEach(file=>transfer.items.add(file));mediaInput.current.files=transfer.files;}
    }
  }
  useEffect(() => { if (trackingNumber) { window.scrollTo({top:0}); document.getElementById("request-posted")?.focus(); } }, [trackingNumber]);

  // UI STATE
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadNote, setUploadNote] = useState<string>("");

  function handleMediaChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    setMediaError("");
    setUploadNote("");

    if (!files.length) {
      setMediaFiles([]);
      return;
    }

    if (files.length > 10) { setMediaError("Choose up to 10 photos or videos."); e.target.value = ""; setMediaFiles([]); return; }
    for (const f of files) {
      const okType = f.type.startsWith("image/") || f.type.startsWith("video/");
      if (!okType) {
        setMediaError("Only photos and videos are accepted.");
        e.target.value = "";
        setMediaFiles([]);
        return;
      }
      if (f.size > MAX_BYTES) {
        setMediaError(
          `${f.name} is too large. Choose files under ${MAX_MB} MB each.`,
        );
        e.target.value = "";
        setMediaFiles([]);
        return;
      }
    }

    setMediaFiles(files);
  }

  // PREVIEWS
  const previews = useMemo(() => {
    return mediaFiles.map((f) => ({
      name: f.name,
      type: f.type,
      url: URL.createObjectURL(f),
    }));
  }, [mediaFiles]);

  // cleanup preview urls
  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  function safeFileName(name: string) {
    // very simple sanitize
    return name.replace(/[^\w.\-]+/g, "_");
  }

  function makeId() {
    // folder id for storage paths
    try {
      // modern browsers
      return crypto.randomUUID();
    } catch {
      // fallback
      return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;

    const form = e.currentTarget;

    if (mediaFiles.length === 0) {
      setMediaError("You must upload at least one photo or video.");
      return;
    }
    if (mediaError) return;

    setFormError("");
    setIsSubmitting(true);
    setUploadNote("Uploading media...");

    try {
      const data = new FormData(form);

      // 1) Upload media to Storage
      const folderId = makeId(); // we'll store files under this folder
      const uploadedUrls: string[] = [];

      for (let i = 0; i < mediaFiles.length; i++) {
        const file = mediaFiles[i];
        setUploadNote(`Uploading ${i + 1}/${mediaFiles.length}: ${file.name}`);

        const ext = file.name.includes(".") ? file.name.split(".").pop() : "";
        const base = safeFileName(file.name.replace(/\.[^/.]+$/, ""));
        const path = `${folderId}/${Date.now()}-${i}-${base}${ext ? "." + ext : ""}`;

        const { error: upErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type || undefined,
          });

        if (upErr) {
          console.error("Upload error:", upErr);
          setFormError(`We couldn’t upload ${file.name}. Please try choosing the file again.`);
          setIsSubmitting(false);
          setUploadNote("");
          return;
        }

        const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);

        if (!pub?.publicUrl) {
          setFormError("We couldn’t save your photo or video. Please try again.");
          setIsSubmitting(false);
          setUploadNote("");
          return;
        }

        uploadedUrls.push(pub.publicUrl);
      }

      // 2) ZIP -> lat/lng (geocode)
      const zip = String(data.get("zip") ?? "").trim();

      const geoResp = await fetch(
        `/api/geocode?q=${encodeURIComponent(zip)}&zip=${encodeURIComponent(zip)}`,
        { cache: "no-store" },
      );

      const geoJson = await geoResp.json();

      if (!geoResp.ok) {
        console.error("Geocode failed:", geoJson);
        setFormError("We couldn’t find that ZIP code. Please check the five digits and try again.");
        setIsSubmitting(false);
        setUploadNote("");
        return;
      }

      const { lat, lng } = geoJson as { lat: number; lng: number };

      const submitted=await marketplace('create_request',{request:{
        first_name:String(data.get('firstName')||''),last_name:String(data.get('lastName')||''),email:String(data.get('email')||''),phone:String(data.get('phone')||''),address:String(data.get('address')||''),zip,title:String(data.get('title')||''),description:String(data.get('description')||''),media_urls:uploadedUrls,lat,lng
      }});
      setTrackingNumber(submitted.request_code);
      setAccessLink(requestAccessPath(String(data.get('email')||'').trim().toLowerCase(),submitted.tracking_number));
      form.reset();
      setMediaFiles([]);
      setMediaError("");
      setUploadNote("");
      setIsSubmitting(false);
    } catch (err) {
      console.error(err);
      setFormError(err instanceof Error ? err.message : "We couldn’t post your repair. Please try again.");
      setIsSubmitting(false);
      setUploadNote("");
    }
  }

  if (trackingNumber) return <div className="nd" style={{maxWidth:680}}><div className="nd-card"><span className="status-pill">Request posted</span><h1 id="request-posted" tabIndex={-1}>You’re all set.</h1><p>{openForBookings ? "Local handymen can now review your repair and send estimates." : "Your repair request is saved. Handyman offers and selection are not available yet. You can view your request at any time."} Check your email for a private link to open your request. Your short code is an easy reference.</p><label>Your request code<input style={{fontSize:32,fontWeight:700,letterSpacing:"0.18em",maxWidth:220}} readOnly value={trackingNumber} onFocus={e=>e.target.select()} /></label><div className="nd-actions"><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(trackingNumber);setCopied(true);}catch{setCopied(false);}}}>{copied ? "Copied" : "Copy request code"}</button><a className="button" href={accessLink}>View my request →</a></div><p className="field-hint">Forgot your link? Use your email and request code on My request to receive another.</p></div></div>;
  return <div className="nd">
    <p className="eyebrow">For your home</p><h1>What needs fixing?</h1><p>Show us the problem. Local handymen will send estimated price ranges—you don’t need to set a budget or name a price.</p>
    {!openForBookings && <div className="nd-notice" role="note"><strong>You can post your repair now.</strong><p>Handyman offers and selection are not available yet. Keep your confirmation email to check your request later. Posting is free and does not book a visit.</p></div>}
    <div className="request-layout"><form className="nd-card" aria-busy={isSubmitting} onSubmit={handleSubmit}>
      <section className="form-section"><p className="eyebrow">01 · Your repair</p><h2>Tell us about the problem</h2><p>A few useful details help handymen give a better estimate.</p>
        <label htmlFor="repair-title">Give it a short title<input id="repair-title" name="title" required maxLength={160} placeholder="For example: a cabinet door won’t close" disabled={isSubmitting}/></label>
        <label htmlFor="repair-description">What’s happening?<textarea id="repair-description" name="description" required maxLength={4000} rows={4} placeholder="Where is the problem? What needs adjusting or replacing? Include approximate sizes if they help." disabled={isSubmitting}/><span className="field-hint">Please leave out phone numbers, email addresses, and other private details.</span></label>
        <label htmlFor="repair-media">Add photos or a short video<input ref={mediaInput} id="repair-media" name="media" type="file" accept="image/*,video/*" multiple required onChange={handleMediaChange} disabled={isSubmitting} aria-describedby={mediaError ? "media-hint media-error" : "media-hint"} aria-invalid={!!mediaError}/><span id="media-hint" className="field-hint">At least 1 file is required. Up to 10 files, {MAX_MB} MB each. Show a close-up and a wider view. Keep faces, private documents, and contact details out of the picture.</span></label>
        {mediaError && <p id="media-error" role="alert" className="nd-notice">{mediaError}</p>}
        {previews.length>0 && <div className="request-media-grid">{previews.map((p,index)=><div key={p.url} className="request-preview"><p>{p.name}</p>{p.type.startsWith("image/")?<img src={p.url} alt={p.name}/>:<video src={p.url} controls/>}<button className="remove-media" type="button" disabled={isSubmitting} aria-label={"Remove "+p.name} onClick={()=>removeMedia(index)}>Remove</button></div>)}</div>}
      </section>
      <section className="form-section"><p className="eyebrow">02 · The location</p><h2>Where is the repair?</h2><p>Handymen see only your ZIP code until a booking is confirmed.</p>
        <label htmlFor="repair-zip">ZIP code<input id="repair-zip" name="zip" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5} autoComplete="postal-code" placeholder="19128" disabled={isSubmitting}/></label>
        <label htmlFor="repair-address">Full address<input id="repair-address" name="address" required maxLength={500} autoComplete="street-address" placeholder="Street address, city, state" disabled={isSubmitting}/><span className="field-hint">Private until your selected handyman’s booking fee is paid.</span></label>
      </section>
      <section className="form-section"><p className="eyebrow">03 · Your contact details</p><h2>How can we reach you?</h2><p>We’ll email your request code and private link. No customer account is needed.</p>
        <div className="form-row"><label htmlFor="repair-first-name">First name<input id="repair-first-name" name="firstName" autoComplete="given-name" required maxLength={100} disabled={isSubmitting}/></label><label htmlFor="repair-last-name">Last name<input id="repair-last-name" name="lastName" autoComplete="family-name" required maxLength={100} disabled={isSubmitting}/></label></div>
        <label htmlFor="repair-email">Email address<input id="repair-email" name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com" disabled={isSubmitting}/></label>
        <label htmlFor="repair-phone">Phone number<input id="repair-phone" name="phone" type="tel" required autoComplete="tel" maxLength={40} placeholder="(215) 555-0123" disabled={isSubmitting}/><span className="field-hint">Your name, phone, email, and address are shared only with the selected handyman after booking confirmation.</span></label>
      </section>
      <div className="nd-notice"><strong>Free to post. No payment to NotDIY.</strong><p>Compare up to three estimates. Agree on the final price with the handyman after the on-site inspection and before work starts. Pay the handyman directly after the repair.</p></div>
      {formError&&<p ref={errorRef} tabIndex={-1} role="alert" className="nd-notice">{formError}</p>}{uploadNote&&<p role="status">{uploadNote}</p>}
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Posting your repair…" : "Post my repair for free"} <span aria-hidden="true">→</span></button>
    </form><aside className="request-aside"><h2>What happens next?</h2><ol><li>{openForBookings ? "Local handymen review your repair and send estimates." : "Your repair is saved. Offers and selection will be available later."}</li><li>You compare up to three offers and choose a handyman.</li><li>After their booking fee is paid, you can contact each other.</li><li>Agree on the final price before work begins.</li></ol><a href="/booking-policy">Read how bookings work →</a></aside></div>
  </div>;
}
