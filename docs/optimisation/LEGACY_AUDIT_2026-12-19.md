# Legacy audit and outreach repair — 2026-12-19

## Repository and release target

Audited the production-linked GitHub repository `bennietay88/bennie-studio`, branch `main`. At audit start, local `main` matched the fetched remote head `0548ee6c7e40f50633bbdd75d6070fc8e4b26c04`, also shown as Ready in the Bennie Studio Vercel production project. The separately discovered `bennietay/bennietay-studio` repository is a different history and is not connected to this Vercel project; it was not modified.

## Scope checked

- Online application roots, public HTML routes and marketing pages, `src/App.tsx`, `src/main.tsx`, route/page components, local admin route composition, lazy modules and redirects.
- API composition (`api/index.ts`), extracted `server/` routes and services, preview link lifetime and access, sales lifecycle, data compatibility and authorization boundaries.
- Offline app entry (`local-outreach.html` → `src/localOutreachMain.tsx`), local Vite config, local server and worker scripts, command launchers, task queue, backup/setup scripts and source-only package workflow.
- Unit/release tests, E2E specs and fixtures, Vite/build configuration, package scripts, GitHub Actions and Vercel Git project linkage.
- Architecture graph and asset/dependency baseline reports. Graph-only unreachable results were manually checked against HTML, Vite plugin, launcher, API composition, E2E and dynamic-import entry points.

This is a source and configured-workflow audit. It does not certify every production account, tenant record, external provider credential, migration state, local operator machine or business workflow.

## Findings and disposition

| Finding | Evidence and disposition |
| --- | --- |
| Individual “Prepare & Email” could create a missing design preview as a side effect of composing a follow-up. | **Fixed.** A separate “Generate and inspect preview” confirmation now precedes generation. Existing saved links go to the inspection step and are reused. The portfolio path remains available. Generation and sends are separate actions. |
| Opening the public preview page from an authenticated staff browser recorded a prospect view and could extend the link. | **Fixed.** The client supplies its optional session token to the viewed endpoint; the server verifies the token and active profile role. Active super-admin/platform-staff inspections return without writing view timestamps or extending expiry. Non-staff opens retain existing view recording. Route tests cover both cases. |
| Unopened preview lifetime and expiry checks. | **Retained and tested.** A share link expires after three days unopened. A prospect open extends it to a maximum of seven days from issue; staff inspection does not extend it. Existing revocation, legacy-token and expiry guards remain. |
| Replied/closed cards could show an earlier send stage, and closed records had no dedicated quick filter. | **Fixed.** Labels now prioritize Archived, Closed, Replied and then confirmed sent stages. The Closed filter includes won/lost and converted records while Archived remains the exhausted no-reply filter. Existing sent-stage filters still rely on confirmed outbound send evidence. |
| Individual and bulk no-preview fallbacks always chose “existing website” copy. | **Fixed.** Both use the shared status-aware template selector for verified existing, no-site or unknown website status. The copy contains the portfolio link and no prospect-specific URL. |
| Local Node launcher could select a Homebrew Node 26 binary before an explicitly configured `NVM_DIR` installation. | **Fixed.** Explicit `NVM_DIR` is checked before system Homebrew candidates. The actual launcher selection regression test passes. |
| Architecture graph listed the local product as unreachable. | **Retained.** The graph starts from `src/main.tsx`, `api/index.ts` and `vite.config.ts`; it does not seed the separately configured `local-outreach.html`, nor script/command entry points. Manually traced its HTML → React entry → routed panels and `Start Bennie Outreach` → portable server/worker path. Local UI/server candidates are live and packaged; they were not deleted. |
| Two outreach draft modules under `src/lib` were imported only by tests and an E2E fixture, not by the online/offline product. | **Moved to `tests/fixtures/`, not discarded.** Tests retain the draft validation and the commercial E2E mock retains its expected copy. This removes test-only modules from product source without dropping their regression coverage. |
| `src/lib/localRevenueExecution.ts` appeared as a graph-unreachable source file. | **Removed after manual call-site audit.** It had no imports, dynamic references, tests, API use or documented consumer; the live local Revenue OS uses separate `localRevenueOS` / `localExecutionV6` modules. It contained no database writes or persisted identifiers. |
| `managedHelmet.tsx` and `headMetadataPolicy.ts` appeared unreachable in the static graph. | **Retained.** `vite.config.ts` redirects `react-helmet-async` imports from `src/` to `managedHelmet.tsx`; that component consumes `headMetadataPolicy.ts`. Removing either would break page metadata and robots handling. |
| `legacyMarketingUrl.ts` has no runtime import and is test-only. | **Retained for compatibility.** `docs/optimisation/CONSOLIDATION_CODE_CLEANUP.md` records its historical URL coverage and keeps it until old-domain URL cutover and compatibility policy are settled. Tests continue to protect those links. |
| Firefox strict CSP reported blocked dynamic code generation from Zod's JIT capability probe. | **Fixed.** A shared browser bootstrap sets Zod's `jitless` runtime configuration before either online or local app imports schemas. Added regression coverage; focused Firefox visual QA now passes with console-error checks enabled. |
| Architecture graph reported import cycles and duplicate function bodies. | **Retained and documented as unresolved audit findings.** Cycles span outreach templates, custom-production design, and outreach completion/commercial reporting. Duplicate bodies include the bulk outreach result update and server/client observability helpers, plus two server credential helpers. They need domain-specific review before deduplication. No changes were made based only on textual similarity. |
| Historical billing mappings, CRM IDs, saved links, migration assets, public legacy URLs and compatibility paths. | **Retained.** Existing inventory/reconciliation docs and call sites support continued use for stored records or external links. No data migration, production database change, provider send, credential edit or historical Git rewrite was performed. |

## Verification

Verification on working tree at base `0548ee6c7e40f50633bbdd75d6070fc8e4b26c04`: `NODE_OPTIONS=--max-old-space-size=4096 npm run production-build` passed type checking, online production build, bundle budgets and 1,256/1,256 release tests; npm audit reported zero vulnerabilities. The local build `npx vite build --config vite.local-outreach.config.ts` passed using audit-only public configuration values (2,753 modules); it reported a 632.65 kB main local JS chunk and Supabase/sonner mixed static/dynamic import warnings. Documented `npm run smoke` and `npm run smoke:audit` passed. Focused Firefox CSP visual QA passed 1/1. CI-aligned Chromium desktop/mobile E2E completed with 571 passed, 69 skipped, 0 failed (640 selected). The test server logged DNS failures for its placeholder `e2e.supabase.co` project and one external availability request returned 503; those calls used no real credentials, and the suite completed with zero failed assertions. A previous broad five-project run was interrupted after reproducing Firefox Zod CSP violations; the focused Firefox test now passes, but the full Firefox/WebKit suite has not been rerun. GitHub Actions and Vercel verification are pending push and must be confirmed against the resulting commit SHA.

## Remaining limitations

- Architecture graph results are candidates, not proof. Its entry-point model omits standalone local app HTML, launch scripts, Vite resolver redirects, and E2E-only imports; each named candidate above was checked manually. The remaining import cycles and duplicate helper bodies are not resolved.
- Offline bundle output reports a >500 KB JavaScript chunk and a static/dynamic Supabase import warning. The build succeeds; these are not included in the online bundle budget and need separate chunking work if startup time becomes a problem.
- Live Supabase tenant isolation, deployed Vercel environment values, private local `worker.env`, provider delivery/replies, all customer records and production migration state are not exercised by local fixtures. No live emails or payments were sent.
- Local CI-aligned Chromium browser run totals and post-push GitHub Actions/Vercel results are pending completion. A local pass alone does not prove production behavior.
