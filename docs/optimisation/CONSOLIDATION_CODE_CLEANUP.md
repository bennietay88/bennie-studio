# Consolidation code cleanup — 2026-12-14

Baseline: `8760027`, PR #96. Repository recursive tree: 1,446 entries; no truncation. Architecture graph from successful CI run 49184520213 (commit 77079ba): 854 analyzed code files, 534 runtime-reachable, 13 non-type runtime-unreachable candidates, no unresolved literal imports or nonliteral dynamic imports, and no unused dependency candidates. This graph predates deletion of ten Neon-backed Growth OS server adapters.

## Removed
- 10 replaced Growth OS direct-SQL modules and direct `postgres` dependency (preceding commit 8760027).
- Duplicate `src/portfolio-native/shared/portfolioSite.ts`: identical Git blob a42255bb22de4c914d96b6db366e309f8f78fa16 to `src/lib/portfolioSite.ts`. All native portfolio TS/TSX files were inspected; the sole reference was migrated to the canonical module. 
- 24 obsolete standalone sidebar/navigation CSS rules in Growth OS. Verified all eight current Growth OS TS/TSX source files have no references to those selectors. CSS 10012 → 8081 characters.
- Updated the stale sitemap regression: Portfolio is deliberately canonical after consolidation; assert the new offer routes and continue excluding private demo/admin URLs.

## Retained deliberately
- `managedHelmet.tsx` and `headMetadataPolicy.ts`: active through the Vite resolver plugin; the architecture inventory now treats `managedHelmet.tsx` as an explicit runtime root. Deleting either would break document head/robots handling.
- `legacyMarketingUrl.ts`: active Vercel middleware compatibility redirect. Keep until the old-domain URL cutover and compatibility policy are settled.
- Public legacy image URLs and migration assets, applied SQL migrations, externally accessible endpoints, historical payment/CRM records, and security policy code. Their names do not prove they are unused.
- No production database or external project was deleted as part of this source cleanup.

## Verification
Latest commit requires exact-head CI and outreach gate. No removal based solely on filename or a zero-incoming graph. Re-run `npm run audit:architecture:graph` after full verification and review any remaining candidates before deletion.


## 2026-12-27 final-check follow-up

- The architecture inventory now starts from hosted and local runtime entry points: `src/main.tsx`, `api/index.ts`, `middleware.ts`, both Vite configs, `src/localOutreachMain.tsx`, `managedHelmet.tsx`, the portable/startup/diagnostic launchers, and the local server/worker scripts. This avoids misclassifying middleware, Vite-injected metadata handling, and the one-click local runtime as dead code.
- Local workspace route panels are lazy-loaded, and the owner workspace now uses the existing TOTP/AAL2 challenge before rendering private workspace data.
- Removed the unreferenced server-side Google Business Profile proxy and its legacy-only test. The active integration remains the browser-only client and its client tests; the setup documentation explicitly states that Google API requests are not proxied through Bennie Studio.
- Centralized the duplicated AAL2 claim guard in `server/authMfa.ts` for configuration backup, integration secrets, runtime AI secrets, and Vercel environment writes. Regression tests cover AAL2, AAL1, subject mismatch, and malformed claims.
- No unused runtime dependency was found. Small exact-body duplicates in client/server observability and the two manual prospect flows were retained because they sit in separate runtime/UI boundaries and are not dead code.
