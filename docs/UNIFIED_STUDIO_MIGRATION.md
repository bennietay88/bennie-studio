# Unified Bennie Studio: migration contract (2026-12-14)

## Decision
User-selected target: app.bennietay.com is the surviving public commercial and application origin; Bennie Studio is the brand. Custom projects (SiteFoundry), managed websites and growth services are offers; portfolio is evidence, not a separate offer. Retain current production engines until parity and rollback gates are satisfied. Do not move or delete domains, databases, projects, or credentials based solely on this proposal.

## Verified production inventory
- app.bennietay.com: bennietay88/bennie-studio, Vite/Express, Supabase, Stripe managed subscriptions; Vercel project prj_6u668ex0Ex4xcu2lIKM41ZI0GV3y, production 5c82df679c0f0ee3f409beed32dc613fc31409b5 at audit.
- web.bennietay.com: bennietayhh/sitefoundry-sales-system, Next.js, PostgreSQL, Stripe custom projects, WordPress fulfilment; Vercel prj_4tpWUTlQPdyb4QOVd7oooSmCRYPw; production 07f01a755d606e3320a976761bcf8957e3256ca5 on feature/businessos-foundation, not main. Preserve this branch's features.
- portfolio.bennietay.com: bennietayhh/portfolio-bennietay, React/Express, Firebase dependencies and studio gateway; Vercel prj_NeuyiTtWoPqV0CJlzf1Zg10dC6nY, production d39915b59a05be27dac918d7baa7dea6838a8d77. Verify actual storage authority from gateway before migration.
- Main bennietay.com remains unchanged in this migration; the surviving commercial origin is app.bennietay.com.
- resources.bennietay.com stays independent; no migration of its products or billing.

## Phase A — commercial consolidation, no destructive changes
1. One public brand and navigation: managed sites, custom WordPress projects, growth, portfolio, contact. Keep direct consultation and preview alternatives.
2. Explicit offer boundaries and real pricing, separate managed recurring service and custom-project deposit flows. No unsupported outcome claims or fake case studies.
3. Keep old URLs and existing checkout, magic-link, webhook, tenant and preview paths operational. Use normal links to existing engines until route parity.
4. Add consistent attribution IDs to links/forms with consent-aware tracking. Measure deduplicated eligible contacts, confirmed deliveries, positive replies, appointments, proposals, and settled payments separately.

## Phase B — shared control plane
Use existing Studio CRM and portfolio CMS, existing SiteFoundry Business Growth OS (no duplicate). Establish service-specific adapters using authenticated server-to-server requests, per-service credentials, idempotency keys, audit logging and retry/reconciliation. Never expose admin credentials to a browser or share session secrets across unrelated origins. Map external IDs in a registry (source system + immutable source ID unique). Do not conflate account email with identity. Read-only first; then controlled writes with source ownership, reconciliation and a kill switch.

Route target: public /services, /portfolio, /custom-websites, /pricing, /contact; /admin/sales, /admin/projects, /admin/portfolio, /admin/finance; /businessos for cross-business growth; /dashboard for clients. Implement only after inventory and role tests. Use shared components and contracts with independent builds for public pages, managed tenant runtime and custom fulfilment.

## Phase C — migration gates
- Snapshot authoritative data and counts, inventory source route and SEO canonical maps, payment contracts, webhooks, auth and domain mappings.
- Reconcile migration dry runs by IDs, currency and monetary totals, record relationships, active subscriptions, projects, and published assets. Maintain an idempotent migration journal and backup.
- Test tenant isolation, role boundaries, login/logout, reset and magic links, approved previews, order deposit/final balance/refund, subscription renewals/cancellation, WP generation/provisioning, custom domains, CMS and lead capture.
- Maintain old webhook URLs for existing contracts or explicitly migrate with replay/idempotency verification. Never redirect payment POST endpoints to marketing pages.
- Release public routing on tested staging, preserve per-path/query mappings, use temporary redirects during verification and permanent redirects only after parity. Verify sitemaps, canonical, language alternates, consent and conversion attribution.
- Keep prior deployments/database readers and reversibility until reconciliation is clean. Do not delete Vercel projects or source stores during cutover.
- If CI fails or no browser/production smoke evidence exists, block merge/promotion.

## Sales recovery is independent of migration
Live changes on Dec 14: four inbound response tasks high priority, 1,324 unverified follow-up tasks low priority, four response drafts staged without send. Three reply tasks and 12 reconciliation tasks still need personal review. Do not activate cold campaigns until business identity, page-specific evidence, recipient eligibility and suppression are verified. Existing stale sending row must be reconciled; do not retry automatically. Run small comparable experiments and scale based on positive responses and paid conversion, not send counts. No automatic billing or outbound changes are authorised by this document.

## Verified SiteFoundry source ownership and migration mapping
Read from deployed SiteFoundry revision 07f01a755d606e3320a976761bcf8957e3256ca5, not the potentially older main branch.

| Source group | Current owner | Migration rule |
| --- | --- | --- |
| leads, crm_activity, admin_tasks | SiteFoundry PostgreSQL | Preserve original UUID and lifecycle; deduplicate only with verified source identity; preserve consent and attribution. Map into Studio lead/task workflow through an idempotent source registry. |
| customers, user_accounts, auth_sessions, client_access_tokens | SiteFoundry auth | Preserve access with tested identity linking or password reset. Do not transfer raw session tokens or assume identical email proves identity. |
| orders, stripe_events, sales_proposals | SiteFoundry payment engine | Preserve source order IDs, Stripe session IDs, payment plan, deposit and balance, currency, event idempotency. Keep old webhook URL operational; no mass resubmission or charge. |
| projects, intakes, project_qa_checks, revision_requests, site_generations | SiteFoundry fulfilment | Preserve customer-approved generation, order linkage, lifecycle, revision limits and delivery timestamps. Do not flatten into managed subscription projects. |
| wordpress_connections, project_deployment_jobs, project_portable_releases, project_ownership_handoffs, project_infrastructure | SiteFoundry delivery | Preserve encrypted credentials and access boundaries; validate export, approval, provisioning and recovery. Re-encrypt server-side only using controlled key migration. |
| accounting_accounts, accounting_journal_entries, accounting_journal_lines, invoices, invoice_lines, accounting_bank_transactions, expenses | SiteFoundry ledger | Reconcile amounts and currencies independently; preserve immutable journal references and refund/accounting integrity. No arithmetic aggregation across currencies. |
| /businessos and existing feature/businessos-foundation deployment | SiteFoundry growth engine | Port deployed revision or maintain secure module boundaries; preserve business identifiers and job idempotency; do not duplicate or overwrite existing Growth OS data. |
| portfolio_cms_records and revisions | Studio Supabase | Already authoritative; separate portfolio gateway reads /api/public/portfolio-cms. Retain approved publication filtering. Import static original concept catalogue and migrate artwork, interactive renderers and CMS layout controls before domain cutover. |

Commercial integration PR #94 adds native catalogue, study, approved project and custom website routes. No checkout, auth, worker, data or DNS cutover is included. Until parity, existing links to original interactive previews and custom checkout remain explicit and functional. Only route-by-route verified permanent redirects after migration. Never redirect webhook, signed preview, reset or private API routes to a generic page.
