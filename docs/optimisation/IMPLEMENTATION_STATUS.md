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
