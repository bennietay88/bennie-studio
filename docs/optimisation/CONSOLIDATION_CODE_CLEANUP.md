# Consolidation code cleanup — 2026-12-14

Baseline: `8760027`, PR #96. Repository recursive tree: 1,446 entries; no truncation. Architecture graph from successful CI run 49184520213 (commit 77079ba): 854 analyzed code files, 534 runtime-reachable, 13 non-type runtime-unreachable candidates, no unresolved literal imports or nonliteral dynamic imports, and no unused dependency candidates. This graph predates deletion of ten Neon-backed Growth OS server adapters.

## Removed
- 10 replaced Growth OS direct-SQL modules and direct `postgres` dependency (preceding commit 8760027).
- Duplicate `src/portfolio-native/shared/portfolioSite.ts`: identical Git blob a42255bb22de4c914d96b6db366e309f8f78fa16 to `src/lib/portfolioSite.ts`. All native portfolio TS/TSX files were inspected; the sole reference was migrated to the canonical module. 
- 24 obsolete standalone sidebar/navigation CSS rules in Growth OS. Verified all eight current Growth OS TS/TSX source files have no references to those selectors. CSS 10012 → 8081 characters.
- Updated the stale sitemap regression: Portfolio is deliberately canonical after consolidation; assert the new offer routes and continue excluding private demo/admin URLs.

## Retained deliberately
- `managedHelmet.tsx` and `headMetadataPolicy.ts`: static import graph misses the Vite resolver redirect to managedHelmet; deleting them would break document head/robots handling.
- `legacyMarketingUrl.ts`: test-only runtime-unreachable compatibility helper; keep until old-domain URL cutover and compatibility policy are settled. Its tests cover 18 historical URLs, not evidence of a runtime caller.
- Public legacy image URLs and migration assets, applied SQL migrations, externally accessible endpoints, historical payment/CRM records, and security policy code. Their names do not prove they are unused.
- No production database or external project was deleted as part of this source cleanup.

## Verification
Latest commit requires exact-head CI and outreach gate. No removal based solely on filename or a zero-incoming graph. Re-run `npm run audit:architecture:graph` after full verification and review any remaining candidates before deletion.
