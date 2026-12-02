# P1 consolidated optimization checkpoint

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.


Base: fb70ca72241dee402da3846b04d76b696cb5568c. No production migration or manual deployment in this checkpoint.
- Backend/reporting: extract pure platform traffic report builder, replace day-by-day repeated array scans with single-pass buckets, and order paginated reads by timestamp plus ID with an upper time fence. API auth and response contract retained. Pagination remains offset-based; a time fence is not a database snapshot.
- Public delivery: bounded in-process request coalescing keyed by cache instance, tenant, site, content version and eligibility scope. All live authorization/entitlement checks remain outside the coalescer; Redis TTL and size limit unchanged. No persistent process cache.
- Frontend: public live USD pricing shares in-flight requests only; no stale prices, no new browser storage, and timeout/error behavior preserved.
- Targeted regressions: cache concurrency, scope/version isolation and recovery; pricing deduplication, timeout and failure; reporting parity and 25,000-row/90-day synthetic fixture.
- Production database catalog: estimated page_views 21,555, tracking_events 2,535, async_jobs 1,299, businesses 20, profiles 3, leads 4. Existing page_views created_at index; tenant-first tracking indexes. No speculative index creation for current small tables.
- Outstanding: full API decomposition, actual cold/warm browser performance (homepage 150 KB target remains open), SQL aggregation at scale, customer AI queue migration with idempotent debit/refund semantics, isolated multi-tenant concurrency and Stripe lifecycle, historical CLI parity and measured infrastructure savings. No claim of P1 closure or real-world performance gains until measured.

## Opt-in local benchmark (no GitHub Actions or Vercel required)
Start the same isolated E2E_TEST=true prebuilt fixture server used by playwright.config.ts on http://127.0.0.1:4173. Do not start this against live credentials. Run:
```sh
node scripts/p1-local-load.mjs
node scripts/p1-browser-benchmark.mjs
```
Both tools reject non-loopback URLs and require the explicit test-fixture health marker. Load is bounded to 60 GET requests and six concurrent requests. Browser measurement reports observed FCP, LCP, CLS and navigation time for desktop/mobile first navigation and warm reload; it does not estimate INP or field performance. These opt-in scripts do not add recurring CI work. Measure before/after on the same machine and fixture; real isolated staging load, customer auth, production browser timings and actual savings still require separate acceptance.

## Second checkpoint
- Fixed CI #311 TypeScript spread-argument error in the pricing loader.
- Customer AI now resolves model routing with the same active/trial period selection as the access guard. Customer provider attempts are capped at 35 seconds with no automatic retries; existing debit-linked refunds remain. Raw exception details are not returned to clients. This is a bounded synchronous path, not a durable paid-generation queue.
- Prepared service-role-only SQL aggregation migration with opt-in application flag PLATFORM_TRAFFIC_SQL_AGGREGATION. Default remains legacy until database migration, SQL/legacy parity, role tests and representative query plans pass. No migration is applied here. Exact tie ordering and SQL JSON metadata conversion should be compared before activation.
- AI queue activation still requires durable result storage, worker crash/debit/refund reconciliation, scoped job result permissions, cancellation, lease recovery and isolated paid-flow tests. Do not enable the unsupported legacy ai_generation type merely to tick a checklist.
- Keep PR #57 as the single CI candidate. No manual Vercel deployment, no live payment or production load tests.

## Production follow-through
- Production 0626a8d, 873/873 release tests passed, no audit vulnerabilities.
- SQL reporting function installed in production as 20261202023329_platform_traffic_report (repository file 20261202020000_platform_traffic_report.sql; same definition, do not reapply blindly). All 48 read-only window/count checks passed, service-role-only EXECUTE verified. 30-day serialized report 20,338 bytes versus page-view projections alone 938,716 bytes (97.8% less; not measured network billing). No customer rows changed.
- Next release defaults to SQL, with explicit PLATFORM_TRAFFIC_SQL_AGGREGATION=false rollback and fallback only for missing RPC. Legacy reads now fail closed on source error; no false empty totals.
- Sampled 5% website-cache outcome-only telemetry, no IDs, hosts or content. Browser metrics and 18-request/6-concurrency fixture load sample integrated in existing full E2E; no separate workflow or deployment.
- Customer generation logs link request and debit IDs; failure logs also record refund outcome. The paid background queue remains deliberately disabled pending durable result/lease/reconciliation acceptance; no live paid tests.
- Real production browser INP/LCP, field cache hit rates, CI main-receipt reuse, actual cost savings and historical CLI parity remain unverified. SQL migration ledger mapping noted above; production activation requires this release to pass CI and deploy.

## Durable AI request checkpoint
- Existing synchronous customer endpoint remains backwards compatible. Optional paid request endpoints: POST /api/ai/generate-async, GET /api/ai/requests/:id, POST /api/ai/requests/:id/cancel. Owner-only status/result, current membership checks, private/no-store, 128 KB payload bound, exact request hash, QStash dispatch dedupe, no provider auto-retries.
- Separate service-only request table; atomic lease-linked debit and result settlement, exactly-once refund on worker loss, refund_pending recovery, queued-only cancellation and expiry. Daily existing cron recovers/dispatches bounded batches; polling can redispatch after 30s. Request payload removed on terminal states; results scrubbed after 24h by recovery. Completed/expired identity rows remain for deduplication. Customer account deletion/retention review required before general rollout.
- Disposable PostgreSQL fixture invokes actual debit/refund migration and queue functions, including wrong lease, duplicate claim/debit, late failure, stale recovery/refund and cancelled claim. Unit tests exercise worker duplicate delivery and revoked access. No live payment/provider calls. Requires passing CI and migration approval/verification before enabling CUSTOMER_AI_ASYNC_ENABLED. Existing UI still uses synchronous API; typed client helpers available for subsequent UI integration.
- Deferred editor-only template normalization from universal App import to custom-domain resolution. Recheck actual gzip closure; no budget weakened.
- No new Vercel cron or dedicated workflow. Existing release pipeline verifies the consolidated change.
