# Performance baseline

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.


Measured local repository baseline from `npm run audit:architecture` on 2026-11-29:

- Public assets after duplicate and image consolidation: 25,583,393 bytes; two template concept JPEGs (1,188,015 B total) were re-encoded at their original dimensions and URLs to 864,259 B, saving 323,756 B; five duplicate JPEG URLs and twenty oversized PNG URLs remain compatible through permanent redirects. The five showcase PNGs (9,366,594 B) were replaced by existing optimized JPEG derivatives (1,686,090 B), saving 7,680,504 B. Eleven unreferenced case-study PNGs (19,648,833 B) now redirect to JPEG derivatives (3,517,771 B), saving 16,131,062 B. Four unreferenced studio PNGs (6,986,624 B) now redirect to JPEG derivatives (1,309,284 B), saving 5,677,340 B.
- Exact duplicate asset pairs: 0 in the current architecture audit (baseline had five pairs totaling 1,573,722 redundant bytes).
- No public asset exceeds 500,000 bytes; largest is 452,655 bytes.
- Takeover baseline `api/index.ts`: 15,365 lines, 778,710 bytes; current `api/index.ts`: 8,690 lines (6,675 fewer lines).
- Dependency counts before cleanup: 43 runtime, 9 development.
- Takeover graph baseline: 503 TS/JS files. Current graph audit: 655 files, zero cycles, zero unresolved local imports after CSS-aware resolution. The graph reports five possible unused ambient type dependencies; `tsx` usage is found in tests, npm scripts and the development entrypoint. Neither result alone certifies runtime usage.

Production build direct HTML asset measurements (Node v26.13.1, local Vite build; latest checkpoint):

| Entry references | Raw | gzip | Brotli |
| --- | ---: | ---: | ---: |
| JavaScript before lazy Supabase loading | 779,555 B | 229,941 B | 198,789 B |
| JavaScript after lazy Supabase loading | 603,064 B | 185,705 B | 160,944 B |
| CSS | 278,941 B | 40,048 B | 29,594 B |
| Total before lazy loading | 1,058,568 B | 270,639 B | 228,387 B |
| Total after lazy loading | 882,005 B | 225,761 B | 190,600 B |

The direct-reference total excludes lazily loaded route chunks. Supabase is now a lazy chunk, reducing initial JavaScript below the 200 KB gzip target; current initial JavaScript is 185,705 B gzip / 160,944 B Brotli. The dashboard overview first view, including the lazy layout, overview, and visible chart, measures 1,079,430 B raw / 336,788 B gzip / 292,973 B Brotli. Rebuilding the previous Recharts version under the same Node 26 environment measured 1,407,970 B / 435,814 B / 376,350 B. The SVG chart reduces that route graph by 328,540 B raw / 99,030 B gzip / 83,268 B Brotli versus that build and brings it below the 350,000 B gzip target. `npm run build` enforces both budgets using `npm run audit:bundle`. This static chunk-graph measurement excludes other dashboard tabs and is not a user-perceived timing measurement; browser, production query and latency measurements remain pending.


## Dashboard analytics transport

Before the current working change, dashboard summary fetched all page-view rows from month start and up to 500 tracked-event rows, then aggregated them in the API process. The implementation now requests a bounded JSON aggregate from `get_dashboard_analytics_summary`, which scans the scoped month and recent lead range in PostgreSQL and returns counts/path summaries instead of raw analytics rows. Recent leads, appointments, business records, and count queries also use narrow projections, and the unused paused-AI balance query is removed. Route-level tests verify response metrics and business scoping. No live payload-size, query-plan, latency, or production measurement has been run; the migration still requires isolated PostgreSQL validation. The isolated PostgreSQL 17 server could not start because `shmget` is denied, including with mmap shared-memory settings.

## Current public-delivery build checkpoint

Latest local build after checkout authorization and approval route extraction (Node v24.8.0, 2026-11-29) measures initial JavaScript at 603,064 B raw / 185,705 B gzip / 160,944 B Brotli and the dashboard first view at 1,079,430 B raw / 336,788 B gzip / 292,973 B Brotli. Both remain within their 200,000 B and 350,000 B gzip limits. These are static local build measurements, not browser performance results.

Published-content cache tests verify that a repeat read with the same tenant/site/`updated_at` key avoids a second full website-content query. This does not measure total request DB calls (eligibility and metadata are rechecked on every request), cache hit rate, latency, or serverless invocations. No production-shaped workload benchmark is available.

## Latest customer handover checkpoint

On 2026-11-30, the latest local Node 24.8.0 full suite passed 810/810 with loopback access, TypeScript lint passed with a 4 GB heap, and the production build passed. Initial JavaScript is 185,709 B gzip and dashboard first-view JavaScript is 336,860 B gzip, within configured budgets. Architecture graph reports 639 files, zero cycles and zero unresolved local imports. These are local checks; migrations, browser E2E, production-shaped data and customer smoke checks remain release gates.
