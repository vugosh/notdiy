import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;create table auth.users(id uuid primary key,email text);
create table requests(id uuid primary key,job_status text,title text,email text);
create function assign_tracking_code(uuid) returns text language sql as $$select 'legacy'::text$$;
create table offers(id uuid primary key,request_id uuid,status text);
`);
await db.exec(
  await readFile(
    new URL(
      "../supabase/migrations/202612060001_booking_fees.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.exec(await readFile(new URL('../supabase/migrations/202612060002_booking_cutover.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/202612060003_offer_price_ranges.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/202612070001_payment_environments.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/202612070002_request_codes.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/202612150001_private_booking_messages.sql',import.meta.url),'utf8'));
const users = [
  "10000000-0000-0000-0000-000000000001",
  "10000000-0000-0000-0000-000000000002",
  "10000000-0000-0000-0000-000000000003",
  "10000000-0000-0000-0000-000000000004",
];
const rid = "20000000-0000-0000-0000-000000000001";
for (const u of users) {
  await db.query("insert into auth.users(id) values($1)", [u]);
  await db.query(
    "insert into nd_billing(handyman_id,payment_method_id,consent_version) values($1,'pm_test','2026-12-06')",
    [u],
  );
}
await db.query("insert into requests(id,job_status,nd_environment) values($1,'awaiting_offers','test')", [rid]);
const payload = {
  request_id: rid,
  payment_mode: "test",
  price_cents: 10000,
  price_max_cents: 12000,
  scope: "Adjust the door latch",
  materials: "Small screws included",
  exclusions: "No replacement door",
  appointment_at: new Date(Date.now() + 86400000 * 3).toISOString(),
  expires_at: new Date(Date.now() + 86400000).toISOString(),
};
const offer = async (user) =>
  (await db.query("select nd_create_offer($1,$2) as data", [user, payload]))
    .rows[0].data;
let first, booking;
test("three free offers; fourth offer and duplicate are rejected", async () => {
  first = await offer(users[0]);
  await offer(users[1]);
  await offer(users[2]);
  await assert.rejects(() => offer(users[3]), /three active offers/);
  assert.equal(
    (await db.query("select count(*)::int n from nd_offers")).rows[0].n,
    3,
  );
});
test("selection is idempotent and another selection cannot replace it", async () => {
  booking = (
    await db.query("select nd_select_offer($1,$2) as data", [rid, first.id])
  ).rows[0].data;
  const again = (
    await db.query("select nd_select_offer($1,$2) as data", [rid, first.id])
  ).rows[0].data;
  assert.equal(booking.id, again.id);
  assert.equal(again.status, "pending_payment");
  assert.equal(again.confirmed_at, null);
  const second = (
    await db.query("select id from nd_offers where handyman_id=$1", [users[1]])
  ).rows[0];
  await assert.rejects(
    () => db.query("select nd_select_offer($1,$2)", [rid, second.id]),
    /already selected/,
  );
});
test("unmatched payment cannot unlock contacts; matching payment confirms once", async () => {
  await db.query(
    "update nd_bookings set payment_intent_id='pi_test' where id=$1",
    [booking.id],
  );
  await assert.rejects(
    () =>
      db.query("select nd_booking_action($1,'system','payment_succeeded',$2)", [
        booking.id,
        { payment_intent_id: "pi_wrong" },
      ]),
    /mismatch/,
  );
  for (let i = 0; i < 2; i++)
    await db.query(
      "select nd_booking_action($1,'system','payment_succeeded',$2)",
      [booking.id, { payment_intent_id: "pi_test" }],
    );
  const b = (
    await db.query("select * from nd_bookings where id=$1", [booking.id])
  ).rows[0];
  assert.equal(b.status, "confirmed");
  assert.equal(b.payment_status, "paid");
  assert.ok(b.confirmed_at);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from nd_booking_events where action='payment_succeeded'",
      )
    ).rows[0].n,
    1,
  );
});
test("rescheduling requires agreement and does not create a charge or booking", async () => {
  const date = new Date(Date.now() + 86400000 * 4).toISOString();
  await db.query("select nd_booking_action($1,'customer','reschedule',$2)", [
    booking.id,
    { appointment_at: date },
  ]);
  let b = (
    await db.query("select * from nd_bookings where id=$1", [booking.id])
  ).rows[0];
  assert.notEqual(new Date(b.appointment_at).toISOString(), date);
  await db.query("select nd_booking_action($1,'handyman','reschedule',$2)", [
    booking.id,
    { appointment_at: date },
  ]);
  b = (await db.query("select * from nd_bookings where id=$1", [booking.id]))
    .rows[0];
  assert.equal(new Date(b.appointment_at).toISOString(), date);
  assert.equal(b.payment_intent_id, "pi_test");
});
test("post-confirmation cancellation does not automatically refund", async () => {
  await db.query("select nd_booking_action($1,'customer','cancel',$2)", [
    booking.id,
    { reason: "Changed plans" },
  ]);
  const b = (
    await db.query("select * from nd_bookings where id=$1", [booking.id])
  ).rows[0];
  assert.equal(b.status, "cancelled");
  assert.equal(b.payment_status, "paid");
  assert.equal(b.refund_status, null);
});
test("refund needs review and supports approval then reconciliation", async () => {
  await db.query(
    "select nd_booking_action($1,'handyman','request_refund',$2)",
    [booking.id, { reason: "Customer no-show; messages attached" }],
  );
  await db.query(
    "select nd_booking_action($1,'admin:test','approve_refund',$2)",
    [booking.id, { reason: "Reviewed both accounts" }],
  );
  let b = (
    await db.query("select * from nd_bookings where id=$1", [booking.id])
  ).rows[0];
  assert.equal(b.payment_status, "refund_pending");
  await db.query("select nd_booking_action($1,'system','refunded',$2)", [
    booking.id,
    { refund_id: "re_test" },
  ]);
  b = (await db.query("select * from nd_bookings where id=$1", [booking.id]))
    .rows[0];
  assert.equal(b.payment_status, "refunded");
});
test("payment arriving after pre-confirmation cancellation queues a full refund", async () => {
  const other = (
    await db.query("select id from nd_offers where handyman_id=$1", [users[1]])
  ).rows[0];
  const b = (
    await db.query("select nd_select_offer($1,$2) data", [rid, other.id])
  ).rows[0].data;
  await db.query(
    "update nd_bookings set payment_intent_id='pi_race' where id=$1",
    [b.id],
  );
  await db.query("select nd_booking_action($1,'customer','cancel',$2)", [
    b.id,
    { reason: "Cancelled before confirmation" },
  ]);
  await db.query(
    "select nd_booking_action($1,'system','payment_succeeded',$2)",
    [b.id, { payment_intent_id: "pi_race" }],
  );
  const current = (
    await db.query("select * from nd_bookings where id=$1", [b.id])
  ).rows[0];
  assert.equal(current.status, "cancelled");
  assert.equal(current.confirmed_at, null);
  assert.equal(current.payment_status, "refund_pending");
});
test("browser roles cannot access commerce tables or mutation functions", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(
      () => db.query("select * from nd_bookings"),
      /permission denied/,
    );
    await assert.rejects(
      () => db.query("select nd_select_offer($1,$2)", [rid, first.id]),
      /permission denied/,
    );
    await db.exec("reset role");
  }
});
test("tracking rate limit is durable and rejects after 30 attempts", async () => {
  for (let i = 0; i < 30; i++)
    assert.equal(
      (await db.query("select nd_rate_limit('test') ok")).rows[0].ok,
      true,
    );
  assert.equal(
    (await db.query("select nd_rate_limit('test') ok")).rows[0].ok,
    false,
  );
});

test("live requests require a separate live card; test and live records cannot mix", async () => {
  const liveId = '20000000-0000-0000-0000-000000000002';
  await db.query("insert into requests(id,job_status,nd_environment,email,title) values($1,'awaiting_offers','live','test@example.com','Live partition test')", [liveId]);
  const livePayload = {...payload, request_id:liveId, payment_mode:'live'};
  await assert.rejects(() => db.query('select nd_create_offer($1,$2)',[users[0],{...livePayload,payment_mode:'test'}]), /environment mismatch/);
  await assert.rejects(() => db.query('select nd_create_offer($1,$2)',[users[0],livePayload]), /Add a payment card/);
  await db.query("insert into nd_billing(handyman_id,payment_mode,payment_method_id,consent_version) values($1,'live','pm_live','2026-12-06')",[users[0]]);
  const liveOffer = (await db.query('select nd_create_offer($1,$2) data',[users[0],livePayload])).rows[0].data;
  assert.equal(liveOffer.payment_mode,'live');
  const liveBooking = (await db.query('select nd_select_offer($1,$2) data',[liveId,liveOffer.id])).rows[0].data;
  assert.equal(liveBooking.payment_mode,'live');
  await assert.rejects(() => db.query("update nd_bookings set payment_mode='test' where id=$1",[liveBooking.id]), /environment mismatch/);
  await assert.rejects(() => db.query("update nd_bookings set offer_id=$1 where id=$2",[first.id,liveBooking.id]), /environment mismatch/);
  const notices = (await db.query("select payment_mode,subject from nd_notifications where recipient='test@example.com'")).rows;
  assert.ok(notices.some(n=>n.subject.includes('new estimate')));
  assert.ok(notices.length >= 2);
  assert.ok(notices.every(n=>n.payment_mode==='live'));
  assert.equal((await db.query('select count(*)::int n from nd_billing where handyman_id=$1',[users[0]])).rows[0].n,2);
});
test("wallet-era requests are archived and cannot receive new offers",async()=>{
  const archiveId='20000000-0000-0000-0000-000000000003';
  await db.query('insert into requests(id) values($1)',[archiveId]);
  assert.equal((await db.query('select nd_environment from requests where id=$1',[archiveId])).rows[0].nd_environment,'legacy');
  await assert.rejects(()=>db.query('select nd_create_offer($1,$2)',[users[0],{...payload,request_id:archiveId}]),/environment mismatch/);
});

test('request references are four digits and unique without replacing private tokens',async()=>{
 const codes=(await db.query('select request_code from requests')).rows.map(r=>r.request_code);
 assert.ok(codes.every(c=>/^\d{4}$/.test(c)));
 assert.equal(new Set(codes).size,codes.length);
});

test("simple estimates need no appointment; booking messages are gated and private", async()=>{
 const request='20000000-0000-0000-0000-000000000099';
 await db.query("insert into requests(id,title,email,job_status,nd_environment) values($1,'TEST ONLY message repair','test@example.com','awaiting_offers','test')",[request]);
 const o=(await db.query('select nd_create_offer($1,$2) data',[users[0],{request_id:request,payment_mode:'test',price_cents:8000,price_max_cents:12000,notes:'Adjust the loose hinge'}])).rows[0].data;
 assert.equal(o.appointment_at,null);assert.equal(o.scope,'Adjust the loose hinge');
 const b=(await db.query('select nd_select_offer($1,$2) data',[request,o.id])).rows[0].data;
 assert.equal(b.appointment_at,null);
 await assert.rejects(()=>db.query('select nd_send_booking_message($1,$2,$3,$4)',[b.id,'customer','Thursday afternoon?','test']),/after booking confirmation/);
 await db.query("update nd_bookings set payment_intent_id='pi_messages' where id=$1",[b.id]);
 await db.query("select nd_booking_action($1,'stripe','payment_succeeded',$2)",[b.id,{payment_intent_id:'pi_messages'}]);
 const m=(await db.query('select nd_send_booking_message($1,$2,$3,$4) data',[b.id,'customer','Thursday afternoon?','test'])).rows[0].data;
 assert.equal(m.actor,'customer');
 await db.query('select nd_send_booking_message($1,$2,$3,$4)',[b.id,'handyman','Yes, I can come at 2 pm.','test']);
 assert.equal((await db.query('select count(*)::int n from nd_booking_messages where booking_id=$1',[b.id])).rows[0].n,2);
 await assert.rejects(()=>db.query('select nd_send_booking_message($1,$2,$3,$4)',[b.id,'customer','Wrong mode','live']),/after booking confirmation/);
 await assert.rejects(()=>db.query('select nd_send_booking_message($1,$2,$3,$4)',[b.id,'admin','Forged sender','test']),/Invalid sender/);
 await db.exec('set role anon');
 await assert.rejects(()=>db.query('select * from nd_booking_messages'),/permission denied/);
 await assert.rejects(()=>db.query('select nd_send_booking_message($1,$2,$3,$4)',[b.id,'customer','Bypass API','test']),/permission denied/);
 await db.exec('reset role');
 const date=new Date(Date.now()+86400000).toISOString();
 await db.query("select nd_booking_action($1,'customer','reschedule',$2)",[b.id,{appointment_at:date}]);
 await db.query("select nd_booking_action($1,'handyman','reschedule',$2)",[b.id,{appointment_at:date}]);
 assert.equal(new Date((await db.query('select appointment_at from nd_bookings where id=$1',[b.id])).rows[0].appointment_at).toISOString(),date);
 await db.query("select nd_booking_action($1,'customer','cancel',$2)",[b.id,{reason:'Testing closed messages'}]);
 await assert.rejects(()=>db.query('select nd_send_booking_message($1,$2,$3,$4)',[b.id,'customer','After cancellation','test']),/conversation is closed/);
 assert.equal((await db.query('select count(*)::int n from nd_booking_messages where booking_id=$1',[b.id])).rows[0].n,2);
});
