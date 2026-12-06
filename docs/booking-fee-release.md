# NotDIY booking fee release

## Release prerequisites

This release is not safe to publish before verifying the actual production Supabase project and inspecting its schema, policies, triggers and SECURITY DEFINER functions. Vercel confirmed project yqujpyjrjbkporrwkfax; its restoration finished December 6, 2026. Schema inspection found 14 requests, 19 offers (3 accepted test offers), 7 auth users, and $191 aggregate historical wallet ledger balance. The owner identified accepted offers as their own tests. Preserve history and balances; never retroactively bill them.

1. Export a database schema/data backup through the actual project before migration.
2. Audit requests/offers/profile schema and all SECURITY DEFINER RPCs and request views for private-data bypasses. Migration expects requests.id and offers.request_id UUIDs, requests.job_status, offers.status, and handyman_profiles(id,full_name,phone).
3. Reconcile legacy accepted jobs, pending Stripe top-ups and wallet balances. Do not retroactively charge a $10 fee on old jobs. New commerce tables preserve legacy records, but new dashboards display the new flow only. Give old bookings a migration or support path before switching existing users.
4. Run the migration on staging first; test browser roles, RPC permissions and request INSERT RETURNING id. Keep backups and old function definitions for rollback.
5. Configure the .env.example variables. Never expose service-role/Stripe secret keys to the browser.
6. Register Stripe webhook /api/stripe/webhook for payment_intent.succeeded, refund.created and refund.updated. Use test keys first. Do not create real charges during acceptance testing. Enable Stripe receipt emails as desired.
7. Add the owner's verified auth.users UUID to nd_admins through privileged SQL. Never let users self-assign admin access.
8. Test end-to-end with Stripe test cards: normal payment, authentication required, declined card, updated card, duplicate selection, webhook retry, pending cancellation/payment race, reviewed refund and rescheduling.
9. Verify transactional email delivery before launch. The durable nd_notifications outbox uses Resend when RESEND_API_KEY and NOTIFICATION_FROM_EMAIL are set. Set NOTIFICATION_FROM_EMAIL to NotDIY <booking@notdiy.com> and NOTIFICATION_REPLY_TO_EMAIL to vugosh@gmail.com. Verify the sender domain and actual delivery, including the Reply-To header. Unsent notifications are visible to admins and retryable; do not claim delivery merely because a message is queued.
10. Enable BOOKING_FEES_ENABLED=true only after these checks, then deploy and verify the live flow.

## Operational details

Only the selected handyman pays $10. Stripe card setup requires explicit consent. Contact data is emitted by server code only after confirmed_at exists and payment_status is paid. The browser cannot query new commerce tables directly. Pending selections expire after 30 minutes on the next tracking/dashboard/selection request, after payment reconciliation; payment still processing is not prematurely released. No extra fee for rescheduling.

Refunds are reviewed in /admin/bookings. Approval queues a refund, and API/webhooks reconcile completion. A failed/pending refund stays visible and can be retried using the same idempotency key. Maintain refund balance. The platform never holds or refunds customer-to-handyman repair payments.

## Verification

npm test runs the actual migration/functions against embedded PostgreSQL. npx tsc --noEmit checks types. npm run build checks the production bundle. UI preview using placeholder credentials verifies public layout only; it cannot prove real authentication, Stripe, database or email integration.
