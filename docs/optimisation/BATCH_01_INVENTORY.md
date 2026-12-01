# Batch 1 — repository inventory
Inspected complete, non-truncated Git tree at ed1d80138c0a05e58f7917550ab898e4696eb579: 895 tracked blobs. Public assets 57,721,078 bytes (141 files); src 5,399,618 bytes (322); api 780,586 bytes (2); server 407,436 bytes (43); supabase 664,954 bytes (139); tests 445,637 bytes (118).
Five byte-identical JPEG pairs are present between public/images/case-studies/photography and public/template-assets (beauty, clinic, professional, renovation, education). Preserve paths until all references, generation scripts and persisted customer URLs are checked. Largest screenshot is 2,057,165 bytes. Asset conversion is a separate verified change.
Prior migration 20261126134030 records retirement of generated_pages, section_templates, local_seo_locations, app_error_logs and website_error_logs. Do not delete migration history or assume current production migration state.
Run npm run audit:architecture and npm run audit:architecture:graph in a checkout with dependencies installed. Graph reports TypeScript-resolved cycles, zero-incoming source candidates, package candidates and dynamic/unresolved imports. It does not prove dead code. Review CSS, HTML, configuration, package scripts, database references, dynamic registrations, and persisted URLs before deletion.
## Current cleanup evidence (2026-11-29)

- Current `npm run audit:architecture`: 25,583,393 public asset bytes, zero exact duplicates, 42 runtime dependencies and 8 development dependencies; no assets exceed 500 KB, with the largest at 452,655 B.
- Current `npm run audit:architecture:graph`: 579 files, zero cycles and zero unresolved local imports. The remaining zero-incoming source candidates are the app entry point and Vite ambient declarations; five `@types/*` package candidates remain because TypeScript resolves their ambient declarations. `tsx` is used in scripts, tests and development startup.
- All 21 CSS files are referenced by source imports or `@import`; no stylesheet was removed based on filename or graph heuristics. Dynamic/runtime registries and user-persisted references still require manual review before declaring dead code.
- Five byte-identical public JPEG copies were removed with permanent redirects and hash checks. Five showcase desktop PNG sources had already been replaced by optimized JPEG derivatives. Eleven unreferenced case-study PNGs were converted to same-dimension quality-82 JPEGs (19,648,833 B → 3,517,771 B) and four unreferenced opaque studio PNGs were converted to same-dimension quality-88 JPEGs (6,986,624 B → 1,309,284 B). Permanent redirects retain all former source URLs and `tests/optimized-showcase-images.test.ts` checks signatures, redirect destinations, and source removal.
- Dependency count is 42 runtime / 8 development; both full and production npm audits last reported zero vulnerabilities. Unused `@google/generative-ai` and `autoprefixer` have been removed; no further package removal is justified by the candidate report alone.
- Current full repository test suite passes (701/701), and production build budgets, TypeScript lint and import graph pass under Node 26. This does not resolve all duplicate-service/code, database-function, dead-route, or persisted-content candidates. Batch 1 remains IN PROGRESS.

- Customer website handover/export now uses a dedicated server route module, maps tenant access errors to correct HTTP statuses, and selects explicit post/product columns and paginates all exported collections beyond the Supabase row cap. Focused handover tests pass; latest full suite is 701/701. Batch 1 remains IN PROGRESS.

- Customer offboarding status is now isolated behind tenant authorization and access errors return the intended status before querying billing state. Focused offboarding and handover tests pass 10/10.

- Managed-service cancellation now registers through a dedicated customer route module. Focused tests cover access denial before data/Stripe calls, minimum-term requests that do not cancel early, and period-end Stripe scheduling. Batch 1 remains IN PROGRESS.

- Customer account deletion now has a dedicated route module; tests cover explicit confirmation, active billing safeguards, member-versus-owner tenant deletion, and API registration. Batch 1 remains IN PROGRESS.

- Permanent account deletion now checks both tenant and profile deletion errors before proceeding to the next destructive step. Focused failure tests verify that a failed delete does not continue to profile or Auth removal.

- Subscription checkout now lives in `server/customerCheckoutRoutes.ts`; the handler preserves catalogue, configured term, Stripe price validation, tax/address, terms acceptance, trial, promotion and idempotency contracts. Unauthorized business access maps to 403 before tenant reads or Stripe calls. Batch 1 remains IN PROGRESS.
