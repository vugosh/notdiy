-- Keep existing offers and appointments. New estimates arrange visits after selection.
begin;
alter table public.nd_offers alter column appointment_at drop not null;
alter table public.nd_bookings alter column appointment_at drop not null;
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
 if coalesce(p_data->>'notes',p_data->>'scope','') ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}|https?://|www[.])' then raise exception 'Keep contact details out of notes'; end if;
 insert into nd_offers(payment_mode,request_id,handyman_id,price_cents,price_max_cents,scope,materials,exclusions,appointment_at,expires_at)
 values(r.nd_environment,r.id,p_user,(p_data->>'price_cents')::int,coalesce((p_data->>'price_max_cents')::int,(p_data->>'price_cents')::int),coalesce(p_data->>'notes',p_data->>'scope',''),coalesce(p_data->>'materials',''),coalesce(p_data->>'exclusions',''),(p_data->>'appointment_at')::timestamptz,coalesce((p_data->>'expires_at')::timestamptz,now()+interval '7 days')) returning * into o;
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
 select * into o from nd_offers where id=p_offer and request_id=p_request and expires_at>now() and (appointment_at is null or appointment_at>now());
 if not found then raise exception 'Offer expired or unavailable'; end if;
 insert into nd_bookings(payment_mode,request_id,offer_id,handyman_id,appointment_at) values(r.nd_environment,p_request,o.id,o.handyman_id,o.appointment_at) returning * into b;
 insert into nd_booking_events(booking_id,actor,action) values(b.id,'customer','selected');
 return to_jsonb(b);
end $$;


create table public.nd_booking_messages (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.nd_bookings(id),
 actor text not null check(actor in ('customer','handyman')),
 message text not null check(length(trim(message)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index nd_messages_booking on public.nd_booking_messages(booking_id,created_at,id);
alter table public.nd_booking_messages enable row level security;
revoke all on public.nd_booking_messages from public,anon,authenticated;
grant all on public.nd_booking_messages to service_role;

-- Accessible only to the server after participant authorization; lock against cancellation races.
create function public.nd_send_booking_message(p_booking uuid,p_actor text,p_message text,p_mode text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b nd_bookings%rowtype; m nd_booking_messages%rowtype; recipient_email text;
begin
 select * into b from nd_bookings where id=p_booking and payment_mode=p_mode for update;
 if not found or b.confirmed_at is null then raise exception 'Messages are available after booking confirmation'; end if;
 if b.status not in ('confirmed','awaiting_confirmation') then raise exception 'This conversation is closed'; end if;
 if p_actor not in ('customer','handyman') or p_actor is null then raise exception 'Invalid sender'; end if;
 insert into nd_booking_messages(booking_id,actor,message) values(b.id,p_actor,trim(p_message)) returning * into m;
 -- Send a notification without message contents or either party's contact details.
 if p_actor='handyman' then select email into recipient_email from requests where id=b.request_id;
 else select email into recipient_email from auth.users where id=b.handyman_id; end if;
 if nullif(trim(recipient_email),'') is not null then
  insert into nd_notifications(booking_id,recipient,subject,message)
  values(b.id,recipient_email,'New message about your NotDIY repair',
  'You have a new message. Open your NotDIY booking page to read and reply. Customers: use My request and your private email link. Handymen: sign in and open My bookings. Please do not reply to this email to contact the other person.');
 end if;
 return to_jsonb(m);
end $$;
revoke all on function public.nd_send_booking_message(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.nd_send_booking_message(uuid,text,text,text) to service_role;

create or replace function public.nd_queue_offer_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare r requests%rowtype;
begin
 select * into r from requests where id=new.request_id;
 if nullif(trim(r.email),'') is null then return new; end if;
 insert into nd_notifications(payment_mode,recipient,subject,message)
 values(new.payment_mode,r.email,'A new estimate for your NotDIY repair',
 'A handyman has sent an estimated price range for: '||r.title||E'\nOpen NotDIY and choose My request. Use your private email link to compare estimates and notes. Arrange your appointment in booking messages after selection and fee confirmation. Your phone and email stay private. Customers pay NotDIY nothing.');
 return new;
end $$;
commit;
