-- Apply immediately before promoting the new application. Reversible grants are backed up first.
begin;
-- Block legacy bypasses. Audit all SECURITY DEFINER functions before production deployment.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('create_offer_and_charge','accept_offer_by_tracking','get_handyman_dashboard_items','get_request_by_tracking','get_offers_for_tracking','handyman_mark_completed','customer_confirm_completion_by_tracking','customer_report_problem_by_tracking')
 loop execute format('revoke execute on function %s from public, anon, authenticated',f.signature); end loop;
end $$;
-- Existing request submission needs INSERT and RETURNING id, not private SELECT access.
revoke select,update,delete on public.requests from anon,authenticated;
grant select(id) on public.requests to anon,authenticated;

-- New requests are created by the server with an unguessable tracking code.
revoke insert on public.requests from anon,authenticated;
revoke insert,update,delete on public.offers from anon,authenticated;
revoke execute on function public.assign_tracking_code(uuid) from public,anon,authenticated;
commit;
