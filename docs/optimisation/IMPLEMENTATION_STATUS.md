# Architecture V2 — incremental implementation
Branch: optimisation/architecture-v2. No production rollout in this batch.
- Batch 1: baseline script and duplicate Vite declaration cleanup; lockfile root reconciled. Full static analysis and measured baseline still required.
- Batch 2: extracted public subscription policy into existing billing lifecycle module; middleware consumes it. Central API decomposition remains.
- Batch 3: preserve existing tenant ownership and rollout flags; full cross-tenant audit and migrations remain.
- Batch 4: explicit public subscription policies preserve legacy differences; funnel downgrade now rejects failed dependency reads rather than treating them as empty. Full entitlement consolidation remains.
- Batch 5: parallel independent portfolio business/settings reads; query plans and index evaluation remain.
Verification: run npm ci, npm run audit:architecture, npm run lint, npm run build, npm test, npm run e2e on isolated environment. No tests executed by this commit. Do not deploy until verification and migration review.
Rollback: revert this commit on the optimisation branch. No schema changes.


## Subsequent implementation
- Extracted request authentication and public domain resolution into registered server modules; preserved routes and existing trial versus handover policies.
- Metadata-only secondary domain resolution no longer retrieves theme, pages and SEO payloads, while retaining all eligibility filters.
- Added targeted authentication and site-scope regression cases. Full route integration and source-inspection tests must be reconciled during verification.
- Remaining: full API decomposition, complete role/tenant audit, canonical multi-site migration, all entitlement consolidation, measured database plans and unused-code audit. No runtime tests performed.

## Batches 1–7 additional implementation
- Business access service extracted with existing role checks preserved; no blanket platform-role policy change.
- Baseline now includes gzip and Brotli artifact sizes.
- Public middleware rejects malformed custom hosts before queries, bounds database fetch durations, and avoids fetching page bodies for robots.txt. No authorization decisions are cached.
- Job claims respect run_after, terminal failure and attempt budget. Admin retry uses compare-and-swap. Worker retry status reflects actual retry decision. QStash dispatch has a bounded timeout.
- Pending: full dead-code inventory, comprehensive entitlement/site migration and query plans, versioned snapshot/CDN invalidation, AI generation worker and polling UI, staging verification. No tests run or schema changes applied.

## Completion inspection and remediation
- Finance routes extracted and accountant pack fails closed on close-period query failure.
- Job status responses require relevant staff permission (sales for public audit, delivery otherwise) or existing owner/tenant access; no-store on successful job reads.
- Queue failure transition is lease-checked; delayed QStash redispatch and exponential backoff added. Without QStash, existing recovery remains necessary; SEO recovery and AI handler migration are not complete.
- Domain resolver coalesces only overlapping requests, bounded to 256 in-flight hosts; no persisted authorization cache.
- Still open: comprehensive dead code removal, full API decomposition, permission matrix review, multi-site data migration, entitlement unification, database query plans, snapshot publishing/invalidation, AI job idempotency and UI polling. Do not classify batches 1–7 as complete before these and consolidated tests.
