begin;
alter table public.nd_offers add column price_max_cents integer;
update public.nd_offers set price_max_cents=price_cents;
alter table public.nd_offers alter column price_max_cents set not null;
alter table public.nd_offers add constraint nd_offer_price_range check(price_max_cents>=price_cents and price_max_cents<=1000000);
create or replace function public.nd_create_offer(p_user uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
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
 insert into nd_offers(request_id,handyman_id,price_cents,price_max_cents,scope,materials,exclusions,appointment_at,expires_at)
 values(r.id,p_user,(p_data->>'price_cents')::int,coalesce((p_data->>'price_max_cents')::int,(p_data->>'price_cents')::int),p_data->>'scope',p_data->>'materials',p_data->>'exclusions',(p_data->>'appointment_at')::timestamptz,(p_data->>'expires_at')::timestamptz) returning * into o;
 return to_jsonb(o);
end $$;

commit;
