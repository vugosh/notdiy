"use client";

export const dynamic = "force-dynamic";

import UiIcon from "@/components/UiIcon";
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

  const [step,setStep]=useState(0);
  const formRef=useRef<HTMLFormElement>(null);
  const titleRef=useRef<HTMLInputElement>(null);
  const stepHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{const repair=new URLSearchParams(window.location.search).get("repair");if(repair&&titleRef.current&&!titleRef.current.value)titleRef.current.value=repair.slice(0,160);},[]);
  function goToStep(next:number) {
    if(next>step) {
      const section=formRef.current?.querySelectorAll<HTMLElement>(".form-section")[step];
      const invalid=Array.from(section?.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>("input,textarea")||[]).find(input=>!input.validity.valid);
      if(invalid){invalid.focus();invalid.reportValidity();return;}
      if(step===0&&!mediaFiles.length){setMediaError("Add at least one photo or video.");mediaInput.current?.focus();return;}
    }
    setStep(next);
    requestAnimationFrame(()=>{stepHeading.current?.focus();document.getElementById("repair-form-start")?.scrollIntoView({block:"start",behavior:"auto"});});
  }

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
    if(step<2){goToStep(step+1);return;}
    const form = e.currentTarget;
    const invalid=Array.from(form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>("input,textarea")).find(input=>!input.validity.valid);
    if(invalid){const section=invalid.closest(".form-section");const index=Array.from(form.querySelectorAll(".form-section")).indexOf(section!);setStep(Math.max(0,index));requestAnimationFrame(()=>{invalid.focus();invalid.reportValidity();});return;}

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
  return <div className="nd repair-wizard">
    <div className="wizard-intro"><span className="mini-icon"><UiIcon name="camera"/></span><div><h1>What needs fixing?</h1><p>A few details. A photo. One less thing on your list.</p></div></div>
    {!openForBookings && <div className="nd-notice" role="note"><strong>You can post your repair now.</strong><p>Handyman offers and selection are not available yet. Keep your confirmation email to check your request later. Posting is free and does not book a visit.</p></div>}
    <nav className="repair-progress" aria-label="Repair request steps">{["Repair","Location","Contact"].map((label,index)=><button key={label} type="button" disabled={isSubmitting||index>step} onClick={()=>goToStep(index)} aria-current={index===step ? "step" : undefined}><span>{index<step?<UiIcon name="check"/>:index+1}</span>{label}</button>)}</nav>
    <div className="request-layout"><form ref={formRef} id="repair-form-start" className="nd-card wizard-form" noValidate aria-busy={isSubmitting} onSubmit={handleSubmit}>
      <section className="form-section" hidden={step!==0}><p className="eyebrow">Step 1 of 3</p><h2 ref={step===0?stepHeading:undefined} tabIndex={-1}>Tell us about the problem</h2>
        <label htmlFor="repair-title">Give it a short title<input ref={titleRef} id="repair-title" name="title" required maxLength={160} placeholder="For example: a cabinet door won’t close" disabled={isSubmitting}/></label>
        <label htmlFor="repair-description">What’s happening?<textarea id="repair-description" name="description" required maxLength={4000} rows={4} placeholder="Where is the problem? What needs adjusting or replacing? Include approximate sizes if they help." disabled={isSubmitting}/><span className="field-hint">Please leave out phone numbers, email addresses, and other private details.</span></label>
        <label htmlFor="repair-media" className="upload-tile"><UiIcon name="camera"/><strong>Add photos or a short video</strong><span>Tap to choose · up to 10 files</span><input ref={mediaInput} id="repair-media" name="media" type="file" accept="image/*,video/*" multiple required onChange={handleMediaChange} disabled={isSubmitting} aria-describedby={mediaError ? "media-hint media-error" : "media-hint"} aria-invalid={!!mediaError}/></label><p id="media-hint" className="field-hint">At least 1 file · {MAX_MB} MB each. Keep faces and private details out of photos.</p>
        {mediaError && <p id="media-error" role="alert" className="nd-notice">{mediaError}</p>}
        {previews.length>0 && <div className="request-media-grid">{previews.map((p,index)=><div key={p.url} className="request-preview"><p>{p.name}</p>{p.type.startsWith("image/")?<img src={p.url} alt={p.name}/>:<video src={p.url} controls/>}<button className="remove-media" type="button" disabled={isSubmitting} aria-label={"Remove "+p.name} onClick={()=>removeMedia(index)}>Remove</button></div>)}</div>}
      </section>
      <section className="form-section" hidden={step!==1}><p className="eyebrow">Step 2 of 3</p><h2 ref={step===1?stepHeading:undefined} tabIndex={-1}>Where is the repair?</h2><p className="privacy-note"><UiIcon name="shield"/> Only your ZIP code is shown before booking.</p>
        <label htmlFor="repair-zip">ZIP code<input id="repair-zip" name="zip" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5} autoComplete="postal-code" placeholder="19128" disabled={isSubmitting}/></label>
        <label htmlFor="repair-address">Full address<input id="repair-address" name="address" required maxLength={500} autoComplete="street-address" placeholder="Street address, city, state" disabled={isSubmitting}/><span className="field-hint">Private until your selected handyman’s booking fee is paid.</span></label>
      </section>
      <section className="form-section" hidden={step!==2}><p className="eyebrow">Step 3 of 3</p><h2 ref={step===2?stepHeading:undefined} tabIndex={-1}>How can we reach you?</h2><p className="privacy-note"><UiIcon name="mail"/> Your private request link goes to your email.</p>
        <div className="form-row"><label htmlFor="repair-first-name">First name<input id="repair-first-name" name="firstName" autoComplete="given-name" required maxLength={100} disabled={isSubmitting}/></label><label htmlFor="repair-last-name">Last name<input id="repair-last-name" name="lastName" autoComplete="family-name" required maxLength={100} disabled={isSubmitting}/></label></div>
        <label htmlFor="repair-email">Email address<input id="repair-email" name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com" disabled={isSubmitting}/></label>
        <label htmlFor="repair-phone">Phone number<input id="repair-phone" name="phone" type="tel" required autoComplete="tel" maxLength={40} placeholder="(215) 555-0123" disabled={isSubmitting}/><span className="field-hint">Your name, phone, email, and address are shared only with the selected handyman after booking confirmation.</span></label>
      </section>
      <div className="wizard-promise" hidden={step!==2}><UiIcon name="check"/><div><strong>Free to post. No payment to NotDIY.</strong><p>Agree on the final price before work. Pay your handyman directly after the repair.</p></div></div>
      {formError&&<p ref={errorRef} tabIndex={-1} role="alert" className="nd-notice">{formError}</p>}{uploadNote&&<p role="status">{uploadNote}</p>}
      <div className="wizard-actions">{step>0&&<button type="button" disabled={isSubmitting} onClick={()=>goToStep(step-1)}>Back</button>}<button type="submit" disabled={isSubmitting}>{isSubmitting ? "Posting your repair…" : step<2 ? "Continue" : "Post my repair for free"}<UiIcon name="arrow"/></button></div>
    </form><aside className="request-aside"><details><summary>What happens next?</summary><ol><li>{openForBookings ? "Local handymen review your repair and send estimates." : "Your repair is saved. Offers and selection will be available later."}</li><li>You compare up to three offers and choose a handyman.</li><li>After their booking fee is paid, you can contact each other.</li><li>Agree on the final price before work begins.</li></ol><a href="/booking-policy">Read how bookings work →</a></details></aside></div>
  </div>;
}
