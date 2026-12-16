import {publicRepairText} from "@/lib/public-repairs";
import {requestAccessPath} from "@/lib/request-access";
import {paymentMode} from "@/lib/payment-mode";
import {randomUUID,createHmac} from "node:crypto";
import {deliverNotifications} from "@/lib/notifications";
import { bookingsOpen, marketplaceActionOpen } from "@/lib/launch-status";
import { NextResponse } from "next/server";
import {
  database,
  payments,
  result,
  optionalResult,
  authenticated,
  customerRequest,
  bookingAction,
  chargeBooking,
  refundBooking,
  reconcilePayment,
  siteUrl,
  expirePendingBooking,
} from "@/lib/marketplace-server";
import {
  POLICY_VERSION,
  validOffer,
  containsContactDetails,
  contactUnlocked,
} from "@/lib/booking-policy";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const customerActions = new Set(["track", "select", "customer_action", "legacy_customer_complete"]);
const reasons = new Set([
  "cancel",
  "reschedule",
  "mark_complete",
  "confirm_complete",
  "request_refund",
  "report_problem",
]);
function publicBooking(b: Record<string, unknown> | null) {
  if (!b) return null;
  const { payment_intent_id, refund_id, ...safe } = b;
  void payment_intent_id;
  void refund_id;
  return {...safe,...Object.fromEntries(["cancellation_reason","refund_reason","refund_decision"].filter(key=>typeof safe[key]==="string").map(key=>[key,publicRepairText(safe[key] as string)]))};
}
export async function POST(req: Request) {
  try {
    // Same-origin JSON requests only. Bearer auth protects handyman/admin operations.
    const origin = req.headers.get("origin");
    const allowedOrigins=new Set([siteUrl(),...(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_BRANCH_URL?['https://'+process.env.VERCEL_BRANCH_URL]:[])]);
    if (origin && !allowedOrigins.has(origin))
      return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
    const body = await req.json();
    const action = String(body.action || "");
    if (!marketplaceActionOpen(action))
      return NextResponse.json({ error: "Handyman selection and booking payments are not available yet. You can still post and view your repair request." }, { status: 503 });
    const db = database();
    if(action==='create_request') {
      const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
      const key=createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY!).update('request:'+ip).digest('hex');
      if(!result(await db.rpc('nd_rate_limit',{p_key:key})))throw new Error('Too many requests. Please try again later.');
      const data=body.request||{};
      for(const field of ['first_name','last_name','email','phone','address','zip','title','description']) if(typeof data[field]!=='string'||!data[field].trim()||data[field].length>4000)throw new Error('Enter all required request details.');
      if(containsContactDetails(data.title+" "+data.description))throw new Error("Keep phone numbers, email addresses, and links out of the repair title and description.");
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)||!/^\d{5}$/.test(data.zip))throw new Error('Enter a valid email and ZIP code.');
      if(!Array.isArray(data.media_urls)||data.media_urls.length<1||data.media_urls.length>10||data.media_urls.some((url:unknown)=>typeof url!=='string'||!url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL+'/storage/v1/object/public/request-media/')))throw new Error('Invalid repair media.');
      if(!Number.isFinite(data.lat)||!Number.isFinite(data.lng)||Math.abs(data.lat)>90||Math.abs(data.lng)>180)throw new Error('Invalid ZIP location.');
      const tracking=randomUUID().replaceAll('-','');
      const created=result(await db.from('requests').insert({first_name:data.first_name.trim(),last_name:data.last_name.trim(),email:data.email.trim().toLowerCase(),phone:data.phone.trim(),address:data.address.trim(),zip:data.zip,title:data.title.trim(),description:data.description.trim(),media_urls:data.media_urls,lat:data.lat,lng:data.lng,status:'new',nd_environment:paymentMode(),tracking_number:tracking}).select('id,request_code').single());
      const link=(origin || siteUrl())+requestAccessPath(data.email.trim().toLowerCase(),tracking);
      result(await db.from('nd_notifications').insert({payment_mode:paymentMode(),recipient:data.email.trim().toLowerCase(),subject:'NotDIY request #'+created.request_code,message:'Your request code is '+created.request_code+'. Open your private request link: '+link+' Keep this link private. Posting and choosing are free for customers.'}));
      const delivery=await deliverNotifications();
      return NextResponse.json({id:created.id,request_code:created.request_code,tracking_number:tracking,email_configured:delivery.configured});
    }
    if(action === 'send_request_link') {
      const email=String(body.email||'').trim().toLowerCase(),code=String(body.request_code||'').trim();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{4,12}$/.test(code))throw new Error('Enter your email and request code.');
      const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
      // Throttle email sending separately from authenticated request viewing.
      for(const raw of ['link-ip:'+ip,'link-email:'+email]) {
        const key=createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY!).update(raw).digest('hex');
        if(!result(await db.rpc('nd_rate_limit',{p_key:key})))throw new Error('Too many attempts. Please try again later.');
      }
      const row=optionalResult(await db.from('requests').select('tracking_number').eq('nd_environment',paymentMode()).eq('request_code',code).ilike('email',email.replaceAll('%','\\%').replaceAll('_','\\_')).maybeSingle());
      if(row) {
        result(await db.from('nd_notifications').insert({payment_mode:paymentMode(),recipient:email,subject:'Your private NotDIY request link',message:'Request #'+code+'\nOpen your request: '+(origin||siteUrl())+requestAccessPath(email,row.tracking_number)+'\nKeep this link private. The request code alone does not grant access.'}));
        await deliverNotifications();
      }
      return NextResponse.json({ok:true,message:'If the email and request code match, we’ve emailed you a private link. Check your inbox and spam folder.'});
    }

    if (customerActions.has(action)) {
      const r = await customerRequest(req, body);
      if(action==='legacy_customer_complete') throw new Error('This booking is archived.');
      if (action === "select") {
        if (process.env.BOOKING_FEES_ENABLED !== "true")
          throw new Error("Booking fees are not enabled yet.");
        const pending = result(
          await db
            .from("nd_bookings")
            .select("id").eq("payment_mode",paymentMode())
            .eq("request_id", r.id)
            .eq("status", "pending_payment"),
        );
        for (const item of pending) await expirePendingBooking(item.id);
        const b = result(
          await db.rpc("nd_select_offer", {
            p_request: r.id,
            p_offer: body.offer_id,
          }),
        );
        try {
          await chargeBooking(b.id);
        } catch (error) {
          console.error(
            "Booking payment pending",
            error instanceof Error ? error.message : "Unknown",
          );
        }
        await deliverNotifications(b.id);
        return NextResponse.json({
          ok: true,
          message:
            "Selection received. The repair address and booking messages unlock after the handyman’s $10 fee is paid. Phone and email stay private.",
        });
      }
      if (action === "customer_action") {
        if (
          !reasons.has(body.booking_action) ||
          ![
            "cancel",
            "reschedule",
            "confirm_complete",
            "report_problem",
          ].includes(body.booking_action)
        )
          throw new Error("Invalid action");
        const b = result(
          await db
            .from("nd_bookings")
            .select("*").eq("payment_mode",paymentMode())
            .eq("id", body.booking_id)
            .eq("request_id", r.id)
            .single(),
        );
        await bookingAction(
          b.id,
          "customer",
          body.booking_action,
          details(body),
        );
        return NextResponse.json({ ok: true });
      }
      const pending = result(
        await db
          .from("nd_bookings")
          .select("id").eq("payment_mode",paymentMode())
          .eq("request_id", r.id)
          .eq("status", "pending_payment"),
      );
      for (const item of pending) await expirePendingBooking(item.id);
      const offers = result(
        await db
          .from("nd_offers")
          .select(
            "id,price_cents,price_max_cents,scope,materials,exclusions,appointment_at,expires_at,created_at,handyman_id",
          )
          .eq("request_id", r.id)
          .order("created_at"),
      );
      const bookings = result(
        await db
          .from("nd_bookings")
          .select("*").eq("payment_mode",paymentMode())
          .eq("request_id", r.id)
          .order("created_at", { ascending: false }),
      );
      const b =
        bookings.find((x) => x.status !== "cancelled") || bookings[0] || null;
      const offered = await Promise.all(
        offers.map(async (o) => {
          const p = optionalResult(
            await db
              .from("handyman_profiles")
              .select("full_name")
              .eq("id", o.handyman_id)
              .maybeSingle(),
          );
          return { ...o, scope:publicRepairText(o.scope), materials:publicRepairText(o.materials), exclusions:publicRepairText(o.exclusions), handyman_name: publicRepairText(p?.full_name || "Local handyman") };
        }),
      );
      const contact = null; // Counterpart phone and email are never returned.
      const events = b
        ? result(
            await db
              .from("nd_booking_events")
              .select("actor,action,details,created_at")
              .eq("booking_id", b.id)
              .order("created_at", { ascending: false })
              .limit(30),
          )
        : [];
      const legacyOffers=result(await db.from('offers').select('id,handyman_id,price_cents,message,status').eq('request_id',r.id));
      const legacyContact=null;
      return NextResponse.json({
        legacy:{offers:legacyOffers.map(o=>({...o,message:publicRepairText(o.message || "")})),contact:legacyContact,job_status:r.job_status},
        request: {
          id: r.id,
          request_code:r.request_code,
          title: publicRepairText(r.title),
          description: publicRepairText(r.description),
          zip: r.zip,
          media_urls: r.media_urls,
        },
        selection_open: bookingsOpen(),
        offers: offered,
        booking: publicBooking(b),
        events:events.map(e=>({...e,details:{...e.details,...(e.details?.reason?{reason:publicRepairText(e.details.reason)}:{})}})),
        contact,
      });
    }
    const user = await authenticated(req);
    if (action === "billing") {
      const billing = optionalResult(
        await db
          .from("nd_billing")
          .select("payment_method_id,consent_version,skills,service_zips").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .maybeSingle(),
      );
      return NextResponse.json({
        ready:
          !!billing?.payment_method_id &&
          billing.consent_version === POLICY_VERSION,
        skills: billing?.skills || "",
        service_zips: billing?.service_zips || "",
      });
    }
    if (action === "setup_card") {
      if (body.consent !== true)
        throw new Error("Agree to the booking fee to save a card.");
      const skills = String(body.skills || "").trim(),
        zips = String(body.service_zips || "").trim();
      if (!skills || !zips || skills.length > 2000 || zips.length > 1000)
        throw new Error("Enter skills and service ZIP codes.");
      let b = optionalResult(
        await db
          .from("nd_billing")
          .select("*").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .maybeSingle(),
      );
      if (!b?.stripe_customer_id) {
        const c = await payments().customers.create(
          { email: user.email, metadata: { handyman_id: user.id } },
          { idempotencyKey: "nd-customer-" + paymentMode() + "-" + user.id },
        );
        result(
          await db
            .from("nd_billing")
            .upsert(
              { handyman_id: user.id, payment_mode:paymentMode(), stripe_customer_id: c.id },
              { onConflict: "handyman_id,payment_mode" },
            ),
        );
        b = { stripe_customer_id: c.id };
      }
      result(
        await db
          .from("nd_billing")
          .update({
            consent_version: POLICY_VERSION,
            consent_at: new Date().toISOString(),
            skills,
            service_zips: zips,
          })
          .eq("handyman_id", user.id).eq("payment_mode",paymentMode()),
      );
      const session = await payments().checkout.sessions.create({
        mode: "setup",
        customer: b.stripe_customer_id,
        payment_method_types: ["card"],
        setup_intent_data: { metadata: { handyman_id: user.id } },
        success_url:
          (origin || siteUrl()) + "/handyman/billing?session_id={CHECKOUT_SESSION_ID}",
        cancel_url: (origin || siteUrl()) + "/handyman/billing",
      });
      return NextResponse.json({ url: session.url });
    }
    if (action === "finish_setup") {
      const session = await payments().checkout.sessions.retrieve(
        String(body.session_id),
      );
      const b = result(
        await db
          .from("nd_billing")
          .select("*").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .single(),
      );
      if (
        session.mode !== "setup" ||
        session.customer !== b.stripe_customer_id ||
        session.status !== "complete"
      )
        throw new Error("Card setup is not complete.");
      const intent = await payments().setupIntents.retrieve(
        String(session.setup_intent),
      );
      if (intent.status !== "succeeded" || !intent.payment_method)
        throw new Error("Card setup is not complete.");
      result(
        await db
          .from("nd_billing")
          .update({ payment_method_id: String(intent.payment_method) })
          .eq("handyman_id", user.id).eq("payment_mode",paymentMode()),
      );
      return NextResponse.json({ ok: true });
    }
    if (action === "offer") {
      if (!validOffer(body))
        throw new Error(
          "Enter a valid estimated minimum, maximum, and notes without contact details.",
        );
      result(
        await db.rpc("nd_create_offer", { p_user: user.id, p_data: {request_id:body.request_id,price_cents:body.price_cents,price_max_cents:body.price_max_cents,notes:body.notes || "",payment_mode:paymentMode()} }),
      );
      await deliverNotifications();
      return NextResponse.json({ ok: true });
    }
    if (action === "browse") {
      if (process.env.VERCEL_ENV === "production" && !bookingsOpen()) return NextResponse.json({ jobs: [] });
      const lat = Number(body.lat),
        lng = Number(body.lng),
        radius = Number(body.radius);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180 ||
        ![5, 10, 15, 25].includes(radius)
      )
        throw new Error("Invalid search area.");
      const rows = result(
        await db
          .from("requests")
          .select(
            "id,title,description,zip,created_at,lat,lng,media_urls,job_status",
          )
          .eq("nd_environment",paymentMode())
          .not("lat", "is", null)
          .gte("lat", lat - radius / 69)
          .lte("lat", lat + radius / 69)
          .order("created_at", { ascending: false })
          .limit(200),
      );
      const ids = rows.map((r) => r.id);
      const active = ids.length
        ? result(
            await db
              .from("nd_bookings")
              .select("request_id").eq("payment_mode",paymentMode())
              .in("request_id", ids)
              .neq("status", "cancelled"),
          )
        : [];
      const old = ids.length
        ? result(
            await db
              .from("offers")
              .select("request_id")
              .in("request_id", ids)
              .eq("status", "accepted"),
          )
        : [];
      const offers = ids.length
        ? result(
            await db
              .from("nd_offers")
              .select("request_id,expires_at").eq("payment_mode",paymentMode())
              .in("request_id", ids)
              .gt("expires_at", new Date().toISOString()),
          )
        : [];
      const blocked = new Set([...active, ...old].map((b) => b.request_id));
      const jobs = rows
        .filter(
          (r) =>
            !blocked.has(r.id) &&
            ![
              "in_progress",
              "completed",
              "waiting_customer_confirmation",
              "dispute",
            ].includes(r.job_status) &&
            offers.filter((o) => o.request_id === r.id).length < 3,
        )
        .map((r) => {
          const rad = Math.PI / 180;
          const a =
            Math.sin(((Number(r.lat) - lat) * rad) / 2) ** 2 +
            Math.cos(lat * rad) *
              Math.cos(Number(r.lat) * rad) *
              Math.sin(((Number(r.lng) - lng) * rad) / 2) ** 2;
          return {
            id: r.id,
            title: publicRepairText(r.title),
            description: publicRepairText(r.description),
            zip: r.zip,
            media_urls: r.media_urls,
            created_at: r.created_at,
            distance_miles:
              3959 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
            public_lat: Math.round(Number(r.lat) * 100) / 100,
            public_lng: Math.round(Number(r.lng) * 100) / 100,
          };
        })
        .filter((r) => r.distance_miles <= radius);
      return NextResponse.json({ jobs });
    }
    if(action==='legacy_handyman_complete') throw new Error('This booking is archived.');
    if (action === "dashboard") {
      const pending = result(
        await db
          .from("nd_bookings")
          .select("id").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .eq("status", "pending_payment"),
      );
      for (const item of pending) await expirePendingBooking(item.id);
      const offers = result(
        await db
          .from("nd_offers")
          .select("*").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
      );
      const bookings = result(
        await db
          .from("nd_bookings")
          .select("*").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
      );
      const items = await Promise.all(
        offers.map(async (o) => {
          const r = result(
            await db
              .from("requests")
              .select("*")
              .eq("id", o.request_id)
              .single(),
          );
          const b = bookings.find((b) => b.offer_id === o.id) || null;
          const events = b
            ? result(
                await db
                  .from("nd_booking_events")
                  .select("actor,action,details,created_at")
                  .eq("booking_id", b.id)
                  .order("created_at", { ascending: false })
                  .limit(20),
              )
            : [];
          return {
            offer: {...o,scope:publicRepairText(o.scope),materials:publicRepairText(o.materials),exclusions:publicRepairText(o.exclusions)},
            request: {
              title: publicRepairText(r.title),
              description: publicRepairText(r.description),
              zip: r.zip,
              media_urls: r.media_urls,
            },
            booking: publicBooking(b),
            events:events.map(e=>({...e,details:{...e.details,...(e.details?.reason?{reason:publicRepairText(e.details.reason)}:{})}})),
            contact: contactUnlocked(b)
              ? {
                  address: r.address,
                }
              : null,
          };
        }),
      );
      const legacy: unknown[] = []; // Old wallet-era jobs remain archived in the database.
      const tx=result(await db.from('wallet_transactions').select('amount_cents').eq('handyman_id',user.id));
      await deliverNotifications();
      return NextResponse.json({ items,legacy,legacy_wallet_cents:tx.reduce((sum,t)=>sum+Number(t.amount_cents),0) });
    }
    if (action === "payment_recovery") {
      const b = result(
        await db
          .from("nd_bookings")
          .select("*").eq("payment_mode",paymentMode())
          .eq("id", body.booking_id)
          .eq("handyman_id", user.id)
          .single(),
      );
      if (b.status !== "pending_payment")
        throw new Error("This booking no longer needs payment.");
      await chargeBooking(b.id);
      const current = result(
        await db.from("nd_bookings").select("*").eq("payment_mode",paymentMode()).eq("id", b.id).single(),
      );
      if (current.payment_status === "paid")
        return NextResponse.json({ paid: true });
      const intent = await payments().paymentIntents.retrieve(
        current.payment_intent_id,
      );
      if (intent.status === "succeeded") {
        await reconcilePayment(intent);
        return NextResponse.json({ paid: true });
      }
      const billing = result(
        await db
          .from("nd_billing")
          .select("payment_method_id").eq("payment_mode",paymentMode())
          .eq("handyman_id", user.id)
          .single(),
      );
      return NextResponse.json({
        client_secret: intent.client_secret,
        payment_method: billing.payment_method_id,
      });
    }
    if (action === "handyman_action") {
      if (
        !reasons.has(body.booking_action) ||
        ![
          "cancel",
          "reschedule",
          "mark_complete",
          "request_refund",
          "report_problem",
        ].includes(body.booking_action)
      )
        throw new Error("Invalid action");
      const b = result(
        await db
          .from("nd_bookings")
          .select("*").eq("payment_mode",paymentMode())
          .eq("id", body.booking_id)
          .eq("handyman_id", user.id)
          .single(),
      );
      await bookingAction(b.id, "handyman", body.booking_action, details(body));
      return NextResponse.json({ ok: true });
    }
    if (["admin_list", "admin_action", "admin_payment_check"].includes(action)) {
      const admin = optionalResult(
        await db
          .from("nd_admins")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle(),
      );
      if (!admin)
        return NextResponse.json(
          { error: "Administrator access required." },
          { status: 403 },
        );
      if (action === "admin_payment_check") {
        const stripe = payments();
        // Read-only checks: never create a customer, payment, or refund here.
        const names = ["customers", "checkout", "setup_intents", "payment_intents", "refunds"];
        const checks = await Promise.allSettled([
          stripe.customers.list({limit:1}), stripe.checkout.sessions.list({limit:1}),
          stripe.setupIntents.list({limit:1}), stripe.paymentIntents.list({limit:1}),
          stripe.refunds.list({limit:1}),
        ]);
        return NextResponse.json({mode:paymentMode(),bookings_open:bookingsOpen(),
          webhook_configured:process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") || false,
          checks:Object.fromEntries(names.map((name,i)=>[name,checks[i].status === "fulfilled"]))});
      }
      if (action === "admin_list") {
        const bookings = result(
          await db
            .from("nd_bookings")
            .select("*").eq("payment_mode",paymentMode())
            .order("created_at", { ascending: false })
            .limit(100),
        );
        const events = result(
          await db
            .from("nd_booking_events")
            .select("*").in("booking_id",bookings.map(b=>b.id))
            .order("created_at", { ascending: false })
            .limit(300),
        );
        const notifications=result(await db.from('nd_notifications').select('id,booking_id,delivered_at,attempts,created_at').eq("payment_mode",paymentMode()).is('delivered_at',null).limit(50));
        return NextResponse.json({ bookings, events,notifications,email_configured:!!process.env.RESEND_API_KEY&&!!process.env.NOTIFICATION_FROM_EMAIL });
      }
      if (
        ![
          "approve_refund",
          "reject_refund",
          "retry_refund",
          "reconcile_payment",
        ].includes(body.booking_action)
      )
        throw new Error("Invalid admin action");
      result(await db.from("nd_bookings").select("id").eq("payment_mode",paymentMode()).eq("id",body.booking_id).single());
      if (body.booking_action === "reconcile_payment") {
        const b = result(
          await db
            .from("nd_bookings")
            .select("*").eq("payment_mode",paymentMode())
            .eq("id", body.booking_id)
            .single(),
        );
        if (b.payment_intent_id)
          await reconcilePayment(
            await payments().paymentIntents.retrieve(b.payment_intent_id),
          );
      } else if (body.booking_action === "retry_refund")
        await refundBooking(body.booking_id);
      else {
        await bookingAction(
          body.booking_id,
          "admin:" + user.id,
          body.booking_action,
          details(body),
        );
        if (body.booking_action === "approve_refund")
          await refundBooking(body.booking_id);
      }
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    // Do not return database internals or payment details to the browser.
    console.error("Marketplace request failed:", message);
    const safe =
      /^(Please |Enter |Choose |Offer |A booking|A legacy|Request |This request|This booking|Add a|Agree |Card setup|Booking |Completed |No |Too many|Invalid |Only |An |Unknown |A refund)/.test(
        message,
      )
        ? message
        : "Could not complete this action. Please try again or contact support.";
    return NextResponse.json({ error: safe }, { status: 400 });
  }
}
function details(body: Record<string, unknown>) {
  const reason = String(body.reason || "").trim();
  if (
    [
      "cancel",
      "request_refund",
      "report_problem",
      "approve_refund",
      "reject_refund",
    ].includes(String(body.booking_action)) &&
    (!reason || reason.length > 4000)
  )
    throw new Error("Enter a reason (up to 4,000 characters).");
  const appointment_at = body.appointment_at
    ? new Date(String(body.appointment_at)).toISOString()
    : undefined;
  return { reason, ...(appointment_at ? { appointment_at } : {}) };
}
