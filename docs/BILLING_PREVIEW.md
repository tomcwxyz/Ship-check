# Ship Check Cloud subscriptions

Proposed £5/month per account, 20 monitored projects. All local and public one-off scanning remains free. The allowance is not enforced yet. Do not sell or advertise live subscriptions until the release gates below pass.

## Test billing on the existing deployment

- Use the existing Ship Check Neon database (currently owner-only); check schema and backup/recovery readiness before applying additive migration 0008.
- Create a Stripe **test-mode** GBP 500p monthly licensed recurring price; configure the test Customer Portal for payment-method changes and cancellation.
- Set SHIP_CHECK_BILLING_PREVIEW=1, SHIP_CHECK_STRIPE_TEST_KEY (sk_test_), SHIP_CHECK_STRIPE_TEST_PRICE, SHIP_CHECK_STRIPE_TEST_WEBHOOK (whsec_).
- Route Stripe test events to /api/billing/preview/webhook: checkout.session.completed, customer.subscription.created/updated/deleted, invoice.paid and invoice.payment_failed.
- Sign in to Cloud, select Test subscription checkout, use Stripe test card, return to dashboard, open test portal and cancel. Verify account mapping and reconciled status in the existing database.
- Repeat checkout, attempt invalid signature, verify replay/out-of-order state reconciliation, payment failure, cancellation, cross-account access and unavailable Stripe/database behaviour.
- Test routes are explicitly opt-in on the existing deployment; no real payment key is accepted. Disable the flag when testing is complete. Test records never confer monitoring access.

## Required before live billing

Separate live subscription storage and mode-specific secrets; verified Stripe webhook/reconciliation; server-side account entitlement policy for every monitoring write, scheduled refresh and notification, including CLI/desktop token sync and CMS pairing/ingest; atomic project allowance across all entry points; explicit pilot exemptions; subscription cancellation/expiry and retention/deletion policy including Stripe customer lifecycle; dashboard billing state; test-mode end-to-end and database integration tests; explicit release configuration. Do not use client redirects as evidence of payment.

Preserve pending source-free Playground handoff through authentication and checkout. Do not transfer raw reports to Stripe or Cloud. No automated full-source rescans are included. Document what happens to existing monitoring and history on cancellation before launch.
