-- Apply to staging first. Existing offers/bookings stay in legacy tables for reconciliation.
-- All new commerce operations are server-only. Never expose the service-role key.
begin;
create table public.nd_billing (
 handyman_id uuid primary key references auth.users(id), stripe_customer_id text unique,
 payment_method_id text, consent_version text, consent_at timestamptz,
 skills text not null default '', service_zips text not null default '', updated_at timestamptz default now()
);
create table public.nd_offers (
 id uuid primary key default gen_random_uuid(), request_id uuid not null references public.requests(id),
 handyman_id uuid not null references auth.users(id), price_cents integer not null check(price_cents >= 1000),
 scope text not null, materials text not null, exclusions text not null default '',
 appointment_at timestamptz not null, expires_at timestamptz not null,
 created_at timestamptz not null default now(), unique(request_id,handyman_id),
 check(expires_at <= appointment_at)
);
create table public.nd_bookings (
 id uuid primary key default gen_random_uuid(), request_id uuid not null references public.requests(id),
 offer_id uuid not null references public.nd_offers(id), handyman_id uuid not null references auth.users(id),
 status text not null default 'pending_payment' check(status in ('pending_payment','confirmed','awaiting_confirmation','completed','cancelled')),
 fee_cents integer not null default 1000 check(fee_cents=1000),
 payment_status text not null default 'unpaid' check(payment_status in ('unpaid','paid','refund_pending','refunded')),
 payment_intent_id text unique, appointment_at timestamptz not null,
 confirmed_at timestamptz, cancelled_at timestamptz, cancelled_by text, cancellation_reason text,
 refund_reason text, refund_status text check(refund_status in ('requested','approved','rejected','refunded')),
 refund_decision text, refund_id text, created_at timestamptz not null default now()
);
create unique index nd_one_active_booking on public.nd_bookings(request_id) where status <> 'cancelled';
create table public.nd_booking_events (
 id bigint generated always as identity primary key, booking_id uuid references public.nd_bookings(id),
 actor text not null, action text not null, details jsonb not null default '{}', created_at timestamptz default now()
);
create table public.nd_rate_limits (key text primary key, hits int not null, expires_at timestamptz not null);
create table public.nd_admins (user_id uuid primary key references auth.users(id));
-- Deny direct browser reads/writes, including via the Supabase REST API.
alter table public.nd_billing enable row level security;
alter table public.nd_offers enable row level security;
alter table public.nd_bookings enable row level security;
alter table public.nd_booking_events enable row level security;
alter table public.nd_rate_limits enable row level security;
alter table public.nd_admins enable row level security;
revoke all on public.nd_billing,public.nd_offers,public.nd_bookings,public.nd_booking_events,public.nd_rate_limits,public.nd_admins from anon,authenticated;
grant all on public.nd_billing,public.nd_offers,public.nd_bookings,public.nd_booking_events,public.nd_rate_limits,public.nd_admins to service_role;
grant usage, select on sequence public.nd_booking_events_id_seq to service_role;

create function public.nd_rate_limit(p_key text) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare n int;
begin
 insert into nd_rate_limits(key,hits,expires_at) values(p_key,1,now()+interval '15 minutes')
 on conflict(key) do update set hits=case when nd_rate_limits.expires_at<now() then 1 else nd_rate_limits.hits+1 end,
 expires_at=case when nd_rate_limits.expires_at<now() then now()+interval '15 minutes' else nd_rate_limits.expires_at end returning hits into n;
 return n<=30;
end $$;

-- Atomic offer cap and free insert. Uses a separate table so legacy wallet triggers cannot debit offers.
create function public.nd_create_offer(p_user uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.requests%rowtype; o nd_offers%rowtype;
begin
 select * into r from requests where id=(p_data->>'request_id')::uuid for update;
 if not found then raise exception 'Request not found'; end if;
 if exists(select 1 from nd_bookings where request_id=r.id and status<>'cancelled') or
 coalesce(r.job_status::text,'') in ('in_progress','completed','waiting_customer_confirmation','dispute') or
 exists(select 1 from offers where request_id=r.id and status::text='accepted') then raise exception 'Request is no longer accepting offers'; end if;
 if not exists(select 1 from nd_billing where handyman_id=p_user and payment_method_id is not null and consent_version='2026-12-06') then raise exception 'Add a payment card and accept the booking fee before offering'; end if;
 if (select count(*) from nd_offers where request_id=r.id and expires_at>now())>=3 then raise exception 'This request already has three active offers'; end if;
 if (p_data->>'appointment_at')::timestamptz<=now() or (p_data->>'expires_at')::timestamptz<=now() then raise exception 'Choose a future appointment and expiry'; end if;
 insert into nd_offers(request_id,handyman_id,price_cents,scope,materials,exclusions,appointment_at,expires_at)
 values(r.id,p_user,(p_data->>'price_cents')::int,p_data->>'scope',p_data->>'materials',p_data->>'exclusions',(p_data->>'appointment_at')::timestamptz,(p_data->>'expires_at')::timestamptz) returning * into o;
 return to_jsonb(o);
end $$;

create function public.nd_select_offer(p_request uuid,p_offer uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare o nd_offers%rowtype; b nd_bookings%rowtype; r requests%rowtype;
begin
 select * into r from requests where id=p_request for update;
 if not found then raise exception 'Request not found'; end if;
 select * into b from nd_bookings where request_id=p_request and status<>'cancelled';
 if found then
  if b.offer_id=p_offer then return to_jsonb(b); end if;
  raise exception 'A booking is already selected';
 end if;
 if coalesce(r.job_status::text,'') in ('in_progress','completed','waiting_customer_confirmation','dispute') or exists(select 1 from offers where request_id=r.id and status::text='accepted') then raise exception 'A legacy booking is already active'; end if;
 select * into o from nd_offers where id=p_offer and request_id=p_request and expires_at>now() and appointment_at>now();
 if not found then raise exception 'Offer expired or unavailable'; end if;
 insert into nd_bookings(request_id,offer_id,handyman_id,appointment_at) values(p_request,o.id,o.handyman_id,o.appointment_at) returning * into b;
 insert into nd_booking_events(booking_id,actor,action) values(b.id,'customer','selected');
 return to_jsonb(b);
end $$;

create function public.nd_booking_action(p_id uuid,p_actor text,p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b nd_bookings%rowtype; instant timestamptz;
begin
 select * into b from nd_bookings where id=p_id for update;
 if not found then raise exception 'Booking not found'; end if;
 if p_action='payment_succeeded' then
  if b.payment_intent_id is distinct from p_data->>'payment_intent_id' then raise exception 'Payment mismatch'; end if;
  if b.payment_status in ('paid','refund_pending','refunded') then return to_jsonb(b); end if;
  if b.status='cancelled' then
   update nd_bookings set payment_status='refund_pending',refund_status='approved',refund_reason='Cancelled before confirmation' where id=p_id;
  else
   update nd_bookings set payment_status='paid',status='confirmed',confirmed_at=now() where id=p_id;
  end if;
 elsif p_action='cancel' then
  if b.status='cancelled' then return to_jsonb(b); end if;
  if b.status='completed' then raise exception 'Completed jobs require a support review'; end if;
  update nd_bookings set status='cancelled',cancelled_at=now(),cancelled_by=p_actor,cancellation_reason=p_data->>'reason' where id=p_id;
  -- After confirmed contact exchange a cancellation never automatically refunds the fee.
 elsif p_action='reschedule' then
  if b.status<>'confirmed' then raise exception 'Only confirmed bookings can be rescheduled'; end if;
  instant:=(p_data->>'appointment_at')::timestamptz;
  if instant<=now() then raise exception 'Choose a future appointment'; end if;
  -- Both parties must approve the same proposed appointment.
  if exists(select 1 from (select * from nd_booking_events where booking_id=p_id and action in ('reschedule_proposed','reschedule_confirmed') order by id desc limit 1) last_event where action='reschedule_proposed' and actor<>p_actor and details->>'appointment_at'=p_data->>'appointment_at') then
   update nd_bookings set appointment_at=instant where id=p_id;
   insert into nd_booking_events(booking_id,actor,action,details) values(p_id,p_actor,'reschedule_confirmed',p_data);
  else
   insert into nd_booking_events(booking_id,actor,action,details) values(p_id,p_actor,'reschedule_proposed',p_data);
  end if;
 elsif p_action='mark_complete' then
  if p_actor<>'handyman' or b.status<>'confirmed' then raise exception 'Booking is not ready'; end if;
  update nd_bookings set status='awaiting_confirmation' where id=p_id;
 elsif p_action='confirm_complete' then
  if p_actor<>'customer' or b.status<>'awaiting_confirmation' then raise exception 'Booking is not ready'; end if;
  update nd_bookings set status='completed' where id=p_id;
 elsif p_action='request_refund' then
  if p_actor<>'handyman' or b.payment_status<>'paid' then raise exception 'No paid fee eligible for review'; end if;
  if b.refund_status in ('requested','approved','refunded') then raise exception 'A refund review already exists'; end if;
  update nd_bookings set refund_status='requested',refund_reason=p_data->>'reason' where id=p_id;
 elsif p_action='approve_refund' then
  if b.refund_status<>'requested' or b.payment_status<>'paid' then raise exception 'No refund to approve'; end if;
  update nd_bookings set refund_status='approved',payment_status='refund_pending',refund_decision=p_data->>'reason' where id=p_id;
 elsif p_action='reject_refund' then
  if b.refund_status<>'requested' then raise exception 'No refund to reject'; end if;
  update nd_bookings set refund_status='rejected',refund_decision=p_data->>'reason' where id=p_id;
 elsif p_action='refunded' then
  update nd_bookings set payment_status='refunded',refund_status='refunded',refund_id=p_data->>'refund_id' where id=p_id;
 elsif p_action<>'report_problem' then raise exception 'Unknown action';
 end if;
 insert into nd_booking_events(booking_id,actor,action,details) values(p_id,p_actor,p_action,p_data);
 select * into b from nd_bookings where id=p_id;
 return to_jsonb(b);
end $$;

revoke all on function public.nd_rate_limit(text),public.nd_create_offer(uuid,jsonb),public.nd_select_offer(uuid,uuid),public.nd_booking_action(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.nd_rate_limit(text),public.nd_create_offer(uuid,jsonb),public.nd_select_offer(uuid,uuid),public.nd_booking_action(uuid,text,text,jsonb) to service_role;

-- Block legacy bypasses. Audit all SECURITY DEFINER functions before production deployment.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('create_offer_and_charge','accept_offer_by_tracking','get_handyman_dashboard_items','get_request_by_tracking','get_offers_for_tracking','handyman_mark_completed','customer_confirm_completion_by_tracking','customer_report_problem_by_tracking')
 loop execute format('revoke execute on function %s from public, anon, authenticated',f.signature); end loop;
end $$;
-- Existing request submission needs INSERT and RETURNING id, not private SELECT access.
revoke select,update,delete on public.requests from anon,authenticated;
grant select(id) on public.requests to anon,authenticated;

-- Durable email outbox. Delivery failures never undo a confirmed payment.
create table public.nd_notifications (
 id bigint generated always as identity primary key,
 event_id bigint references public.nd_booking_events(id),
 booking_id uuid references public.nd_bookings(id),
 recipient text not null, subject text not null, message text not null,
 delivered_at timestamptz, attempts integer not null default 0,
 created_at timestamptz not null default now(), unique(event_id,recipient)
);
alter table public.nd_notifications enable row level security;
revoke all on public.nd_notifications from public,anon,authenticated;
grant all on public.nd_notifications to service_role;
grant usage,select on sequence public.nd_notifications_id_seq to service_role;
create function public.nd_queue_booking_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare b nd_bookings%rowtype; r requests%rowtype; email_address text; subject_line text; content text;
begin
 if new.action not in ('selected','payment_succeeded','cancel','reschedule_proposed','reschedule_confirmed','mark_complete','confirm_complete','request_refund','approve_refund','reject_refund','refunded','report_problem') then return new; end if;
 select * into b from nd_bookings where id=new.booking_id;
 select * into r from requests where id=b.request_id;
 subject_line:='NotDIY booking update: '||replace(new.action,'_',' ');
 content:='Repair: '||coalesce(r.title,'Small repair')||E'\nStatus: '||b.status||E'\nOpen your NotDIY booking page for details. Customers pay the handyman directly. Cancellations do not automatically refund a confirmed introduction fee.';
 if nullif(trim(r.email),'') is not null then
  insert into nd_notifications(event_id,booking_id,recipient,subject,message) values(new.id,b.id,r.email,subject_line,content) on conflict do nothing;
 end if;
 select email into email_address from auth.users where id=b.handyman_id;
 if email_address is not null then
  insert into nd_notifications(event_id,booking_id,recipient,subject,message) values(new.id,b.id,email_address,subject_line,content) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.nd_queue_booking_email() from public,anon,authenticated;
create trigger nd_booking_email after insert on public.nd_booking_events for each row execute function public.nd_queue_booking_email();

-- New requests are created by the server with an unguessable tracking code.
revoke insert on public.requests from anon,authenticated;
revoke insert,update,delete on public.offers from anon,authenticated;
revoke execute on function public.assign_tracking_code(uuid) from public,anon,authenticated;
commit;
