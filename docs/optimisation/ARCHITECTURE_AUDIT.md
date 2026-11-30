# Architecture audit

## Scope and evidence

Repository: `bennietay88/bennie-studio`, branch `optimisation/architecture-v2`, fetched head `af42849` (2026-11-29). Audits run locally in an isolated worktree based on that head. The takeover baseline reported 15,365 lines in `api/index.ts`, 43 server modules, 300 frontend TypeScript files, 138 Supabase files and 118 tests. Current `api/index.ts` is 10,035 lines, `server/` has 93 TypeScript files, `src/` has 304 TS/TSX files, Supabase has 143 files, and `tests/` has 180 files. The latest graph run is recorded in the implementation tracker. Latest asset audit: 25,583,393 B with zero exact duplicates and no assets above 500 KB. See [BATCH_01_INVENTORY.md](BATCH_01_INVENTORY.md).

## Findings

- Existing server modules cover useful domains. Internal AI draft, customer subscription cancellation, customer AI generation/usage, sales inbox, prospect engagement, sales tasks, public call booking, public commercial pricing, Google Places, monthly reports, email-provider admin, dashboard summary, SEO customer and SEO admin routes have since been extracted. Customer website handover/export is registered through `server/websiteHandoverExportRoutes.ts`; customer offboarding status through `server/customerOffboardingRoutes.ts`; and paid onboarding handoff through `server/customerOnboardingCompletionRoutes.ts`. Focused checks preserve scoped reads, explicit access statuses and registration order. `api/index.ts` and module counts are tracked in `MODULE_INVENTORY.md`; most route logic remains in the entry point.
- Five exact duplicate JPEG copies were removed from the case-study photography path; permanent redirects preserve those public URLs. Five showcase full-size JPEG derivatives that lacked valid JPEG markers were regenerated from source PNGs. Eleven legacy case-study PNGs and four opaque studio PNGs were converted to JPEG derivatives, with permanent redirects preserving their public URLs. Two referenced template concept JPEGs were re-encoded at original dimensions and URLs, saving 323,756 bytes. The refreshed audit reports 25,583,393 public asset bytes and zero duplicate asset groups.
- The graph is a candidate generator, not a reachability proof: it does not fully model CSS/HTML entrypoints, route registries, external imports or database/runtime references.
- A tenant/site/version-keyed published-site cache and route-level cross-tenant tests now exist; its database version trigger remains unapplied and end-to-end lifecycle/scale evidence remains open.
- Extracted internal AI draft routes are now registered through `server/internalAiDraftRoutes.ts`; route contracts and staff denial are exercised by a focused test.
- Customer cancellation lifecycle now registers through `server/customerSubscriptionRoutes.ts`; focused tests cover access denial before billing reads and duplicate-request idempotency without a repeated Stripe call.
- Customer AI generation and usage routes now register through separate server modules at their original composition points. Focused checks cover middleware ordering, tenant scope, and atomic credit deduction/refund safeguards.
- Sales inbox and prospect engagement reads now register through `server/salesInboxRoutes.ts`; non-sales users are rejected before querying the inbox data. Manual follow-up and task mutation routes register through `server/salesTaskRoutes.ts`; customer roles are rejected before data writes.
- Existing optimization work is incremental; see [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). No batch is represented as complete.
- All 21 current CSS files are statically referenced. Broader duplicate component/service and database function analysis remains incomplete; graph candidates alone are not treated as deletion evidence.

## Limitations

The system Node executable is v24.8.0, but Node v26.13.1 is available through the task-local npm cache and was used for `npm ci`, lint, build, tests and production dependency audit. Browser E2E is blocked before test execution by macOS MachPort bootstrap permission denial. Production-shaped database/performance measures remain pending. Read-only catalog, privilege, index, migration-ledger and synthetic-tenant EXPLAIN queries were run against the connected `website builder` project; no application rows were selected and no database changes were made.
