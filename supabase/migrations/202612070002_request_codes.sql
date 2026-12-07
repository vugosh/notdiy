begin;
alter table public.requests add column request_code text check(request_code ~ '^[0-9]{4,12}$');
create unique index nd_request_code_unique on public.requests(nd_environment,request_code);
-- Four digits initially; longer references remain supported when all 10,000 are used.
create sequence public.nd_long_request_code start 10000;
revoke all on sequence public.nd_long_request_code from public,anon,authenticated;
create function public.nd_assign_request_code() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare candidate text; attempt int;
begin
 if new.request_code is not null then return new; end if;
 perform pg_advisory_xact_lock(hashtext('nd_request_code:'||new.nd_environment));
 for attempt in 1..32 loop
  candidate:=lpad(floor(random()*10000)::int::text,4,'0');
  if not exists(select 1 from requests where nd_environment=new.nd_environment and request_code=candidate) then new.request_code:=candidate; return new; end if;
 end loop;
 select lpad(n::text,4,'0') into candidate from generate_series(0,9999) n where not exists(select 1 from requests where nd_environment=new.nd_environment and request_code=lpad(n::text,4,'0')) limit 1;
 if candidate is null then candidate:=nextval('nd_long_request_code')::text; end if;
 new.request_code:=candidate;
 return new;
end $$;
revoke all on function public.nd_assign_request_code() from public,anon,authenticated;
create trigger nd_request_code before insert or update on public.requests for each row execute function public.nd_assign_request_code();
update public.requests set request_code=null where request_code is null;
alter table public.requests alter column request_code set not null;
create or replace function public.nd_queue_offer_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare r requests%rowtype;
begin
 select * into r from requests where id=new.request_id;
 if nullif(trim(r.email),'') is null then return new; end if;
 insert into nd_notifications(payment_mode,recipient,subject,message)
 values(new.payment_mode,r.email,'A new estimate for your NotDIY repair',
 'A handyman has sent an estimated price range for: '||r.title||E'\nOpen NotDIY and choose My request. Enter your email and request code from your confirmation to receive a private access link. Compare the range, scope, materials, and visit time before choosing. Customers pay NotDIY nothing.');
 return new;
end $$;
commit;
