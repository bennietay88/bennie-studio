# P1 consolidated optimization checkpoint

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
