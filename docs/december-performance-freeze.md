# December production performance review

Baseline: production commit 02db692cd8e95879bdacbf7a4a7614012c073f66 confirmed READY on app.bennietay.com. Sampled Vercel production logs, 15 December 2026, 02:07–02:37 UTC (previous release): public pricing examples 189–875 ms server handler duration, public site config examples 801–1105 ms, showcase 358 ms, CMS 302–791 ms. These are examples, not browser timings or representative percentiles.

Database read-only inspection: estimated live rows sales_messages 12,546 (24 MB), sales_tasks 4,109, tracking_events 2,590, prospects 1,731. Existing task status/due, message delivery/date, prospect and tenant indexes are in place. No schema or data changes; do not add indexes without query-plan evidence. No payments or outreach touched.

Changes:
- Self-contained admin screens bypass 12 legacy root reads. Legacy modules still load their data on demand with account/role key and stale response guard.
- Customer dashboard reads begin concurrently after session verification; preserve authorization/response checks and error handling. Single tenant-filtered subscription channel replaces five registrations, existing coalescer retained.
- Pricing waiver and catalogue reads overlap; prices remain no-store, live waiver must verify, errors fail closed.
- Source-level regression contracts added. Existing browser, release, security, and bundle gates unchanged.

Acceptance: run full CI including all shards, verify admin and customer role navigation, error handling, authenticated access, current pricing, and payment fixture. Measure real before/after same region/device/network using public pages and authenticated workspaces; report LCP, INP, CLS and median/p95 handler latency when enough observations exist. No percentage speed improvement claimed without those measurements. Keep production release frozen until CI and live checks pass.
