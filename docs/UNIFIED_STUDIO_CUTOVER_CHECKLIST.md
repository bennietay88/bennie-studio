# Unified Studio cutover

Canonical app: https://app.bennietay.com. Separate SiteFoundry and Portfolio sites must not accept new orders or leads after the redirect cutover.

## Replaced modules
- The Growth OS routes use authenticated Studio Supabase RPCs (home, read, action and worker), not Neon SQL. The ten old direct-SQL adapters and their direct postgres dependency are removed.
- Portfolio CMS, prospect labels, leads and historical test orders are stored in Studio Supabase.
- No customer login, password hash, API secret, Stripe customer identity or test payment is copied into live billing.

## Release checks before retiring the old apps
1. Latest PR CI and outreach gate pass; smoke test the actual production build and the canonical domain. Confirm authenticated CRM and template reads and saves, with test-only outreach approval. Do not send to real prospects merely to test a release.
2. Confirm canonical URLs /portfolio, /custom-websites, /ecommerce, /agency-partners and all 20 studies are indexed via sitemap and preserve old inbound paths with redirects. Legacy demo paths should route to available demonstrations or their concept studies.
3. Test custom quote acceptance, MYR payment scope, deposit/balance handling, signed webhook verification, idempotency, and ownership handover. These are not marked migrated merely because the package catalogue exists.
4. Inventory all legacy source tables, reconcile migrated records and preserve required financial/test metadata. Verify no live dependency on old payment endpoints or database.
5. Redirect old domains; observe canonical API and webhook health before retiring old deployments and database projects. Keep audit trail of what was deleted and why. Do not delete unrelated businesses or shared data.
