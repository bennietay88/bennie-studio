# P0/P1 commercial source candidate — 2026-12-03

Base: 11090785a163c1ce4a808ff723fc210d45141905. This candidate is independently derived from main; no stale PRs are merged. It is NOT the source of CLI deployment dpl_86n5T8GQDsgtqVb1i3is2wFXKGp2. No ref update or deployment is intended before reconciliation.

- P0: guard async profile loads against logout, account switching and older requests; fail closed when protected-route profile identity or business scope cannot be verified. Preserve server-owned profile provisioning and billing checks.
- P0: malformed saved consent must not fall back to stale in-memory permission. Unavailable storage behavior and configured banner policy remain unchanged.
- P1: reuse current authenticated business projection in dashboard shell, avoid repeating auth/profile/business lookups, and restrict maintenance badge subscription to super-admin. Key feature state by user and business, discard stale requests and query legacy plan settings only if primary plans unavailable.
- Verification: targeted guard and consent unit tests run in isolated Node 22 (10/10 passed, all four tested files verified against GitHub blob hashes); three source-level assertion groups independently evaluated against the candidate source. Full integration is not verified. Full typecheck, browser, SQL, Stripe sandbox and consolidated release tests still required on the reconciled tree.
- Remaining gates: CLI source recovery, 100 unmatched migration versions each direction, two-tenant integration tests, authenticated onboarding/publishing/enquiry, existing outreach eligibility including suppression, Stripe sandbox lifecycle, browser consent revocation and measured dashboard performance. No production migration, payment, customer write, outreach send or deployment was performed.

- Migration inventory: [PRODUCTION_MIGRATION_VERSION_INVENTORY_20261203.md](./PRODUCTION_MIGRATION_VERSION_INVENTORY_20261203.md), fresh complete ledger comparison; historical effect reconciliation still open.

## Reconciliation follow-through

See [recorded SQL content comparison](./PRODUCTION_MIGRATION_SQL_RECONCILIATION_20261203.md) and [live commercial schema checks](./COMMERCIAL_SCHEMA_EFFECT_RECONCILIATION_20261203.md). These do not supersede the source recovery or final test gate. The candidate application code is unchanged.
