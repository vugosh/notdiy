-- Preserve all historical records. Partition new activity by deployment mode.
begin;
-- Private rollback snapshot, outside the API-exposed public schema.
create schema notdiy_backup_20261207;
revoke all on schema notdiy_backup_20261207 from public,anon,authenticated;
create table notdiy_backup_20261207.requests as table public.requests;
create table notdiy_backup_20261207.nd_billing as table public.nd_billing;
create table notdiy_backup_20261207.nd_offers as table public.nd_offers;
create table notdiy_backup_20261207.nd_bookings as table public.nd_bookings;
create table notdiy_backup_20261207.nd_notifications as table public.nd_notifications;
alter table public.requests add column nd_environment text not null default 'legacy' check(nd_environment in ('legacy','test','live'));
alter table public.nd_billing add column payment_mode text not null default 'test' check(payment_mode in ('test','live'));
alter table public.nd_billing drop constraint nd_billing_pkey;
alter table public.nd_billing add primary key(handyman_id,payment_mode);
alter table public.nd_offers add column payment_mode text not null default 'test' check(payment_mode in ('test','live'));
alter table public.nd_bookings add column payment_mode text not null default 'test' check(payment_mode in ('test','live'));
alter table public.nd_notifications add column payment_mode text not null default 'test' check(payment_mode in ('test','live'));
update public.requests set nd_environment='test' where id in(select request_id from public.nd_offers) or title like 'TEST ONLY%';
create index nd_requests_environment on public.requests(nd_environment);
create index nd_bookings_environment on public.nd_bookings(payment_mode,created_at);
create index nd_notifications_environment on public.nd_notifications(payment_mode,delivered_at);

-- Reject mixed references even if a future server query forgets its partition filter.
create function public.nd_check_environment() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare request_mode text; offer_mode text;
begin
 select nd_environment into request_mode from requests where id=new.request_id;
 if request_mode is distinct from new.payment_mode then raise exception 'Request environment mismatch'; end if;
 if tg_table_name='nd_bookings' then
  select payment_mode into offer_mode from nd_offers where id=new.offer_id and request_id=new.request_id and handyman_id=new.handyman_id;
  if offer_mode is distinct from new.payment_mode then raise exception 'Offer environment mismatch'; end if;
 end if;
 return new;
end $$;
revoke all on function public.nd_check_environment() from public,anon,authenticated;
create trigger nd_offer_environment before insert or update on public.nd_offers for each row execute function public.nd_check_environment();
create trigger nd_booking_environment before insert or update on public.nd_bookings for each row execute function public.nd_check_environment();
create function public.nd_notification_environment() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.booking_id is not null then select payment_mode into new.payment_mode from nd_bookings where id=new.booking_id; end if;
 return new;
end $$;
revoke all on function public.nd_notification_environment() from public,anon,authenticated;
create trigger nd_notification_mode before insert on public.nd_notifications for each row execute function public.nd_notification_environment();
create or replace function public.nd_create_offer(p_user uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.requests%rowtype; o nd_offers%rowtype;
begin
 select * into r from requests where id=(p_data->>'request_id')::uuid for update;
 if not found then raise exception 'Request not found'; end if;
 if r.nd_environment not in ('test','live') or r.nd_environment is distinct from p_data->>'payment_mode' then raise exception 'Request environment mismatch'; end if;
 if exists(select 1 from nd_bookings where request_id=r.id and status<>'cancelled') or
 coalesce(r.job_status::text,'') in ('in_progress','completed','waiting_customer_confirmation','dispute') or
 exists(select 1 from offers where request_id=r.id and status::text='accepted') then raise exception 'Request is no longer accepting offers'; end if;
 if not exists(select 1 from nd_billing where handyman_id=p_user and payment_mode=r.nd_environment and payment_method_id is not null and consent_version='2026-12-06') then raise exception 'Add a payment card and accept the booking fee before offering'; end if;
 if (select count(*) from nd_offers where request_id=r.id and expires_at>now())>=3 then raise exception 'This request already has three active offers'; end if;
 if (p_data->>'appointment_at')::timestamptz<=now() or (p_data->>'expires_at')::timestamptz<=now() then raise exception 'Choose a future appointment and expiry'; end if;
 insert into nd_offers(payment_mode,request_id,handyman_id,price_cents,price_max_cents,scope,materials,exclusions,appointment_at,expires_at)
 values(r.nd_environment,r.id,p_user,(p_data->>'price_cents')::int,coalesce((p_data->>'price_max_cents')::int,(p_data->>'price_cents')::int),p_data->>'scope',p_data->>'materials',p_data->>'exclusions',(p_data->>'appointment_at')::timestamptz,(p_data->>'expires_at')::timestamptz) returning * into o;
 return to_jsonb(o);
end $$;

create or replace function public.nd_select_offer(p_request uuid,p_offer uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare o nd_offers%rowtype; b nd_bookings%rowtype; r requests%rowtype;
begin
 select * into r from requests where id=p_request for update;
 if not found then raise exception 'Request not found'; end if;
 if r.nd_environment not in ('test','live') then raise exception 'Request is archived'; end if;
 select * into b from nd_bookings where request_id=p_request and status<>'cancelled';
 if found then
  if b.offer_id=p_offer then return to_jsonb(b); end if;
  raise exception 'A booking is already selected';
 end if;
 if coalesce(r.job_status::text,'') in ('in_progress','completed','waiting_customer_confirmation','dispute') or exists(select 1 from offers where request_id=r.id and status::text='accepted') then raise exception 'A legacy booking is already active'; end if;
 select * into o from nd_offers where id=p_offer and request_id=p_request and expires_at>now() and appointment_at>now();
 if not found then raise exception 'Offer expired or unavailable'; end if;
 insert into nd_bookings(payment_mode,request_id,offer_id,handyman_id,appointment_at) values(r.nd_environment,p_request,o.id,o.handyman_id,o.appointment_at) returning * into b;
 insert into nd_booking_events(booking_id,actor,action) values(b.id,'customer','selected');
 return to_jsonb(b);
end $$;

-- A new estimate should bring the customer back without disclosing contact details.
create function public.nd_queue_offer_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare r requests%rowtype;
begin
 select * into r from requests where id=new.request_id;
 if nullif(trim(r.email),'') is null then return new; end if;
 insert into nd_notifications(payment_mode,recipient,subject,message)
 values(new.payment_mode,r.email,'A new estimate for your NotDIY repair',
 'A handyman has sent an estimated price range for: '||r.title||E'\nOpen NotDIY and choose My request. Enter your email and the tracking number from your original confirmation. Compare the range, scope, materials, and visit time before choosing. Customers pay NotDIY nothing.');
 return new;
end $$;
revoke all on function public.nd_queue_offer_email() from public,anon,authenticated;
create trigger nd_offer_email after insert on public.nd_offers for each row execute function public.nd_queue_offer_email();
commit;
