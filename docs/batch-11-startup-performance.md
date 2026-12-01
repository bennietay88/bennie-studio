# Batch 11 — startup and rendering performance

Baseline production commit: 7773107704b328e461912e8922bd4b4b62bedf81. Observed CMS server duration: 659 ms; site config: 675 ms (one request each, not browser timings).

Changes: remove data promises from public lazy route loaders; use component-level published content hooks; provide a static, linked homepage first-paint shell; remove it on React route commit; preserve protected route loading and server-authoritative pricing; defer anonymous public auth session bootstrap and lazy-load Sentry; move testimonial Supabase import into its effect; opt anonymous published CMS/showcase responses into short CDN caching; report the entire homepage JS closure.

## Verification
- npm run production-build
- npx playwright test e2e/public-startup-performance.spec.ts --project=chromium-desktop --project=mobile-chromium
- Verify delayed, failed and overridden CMS responses; verify homepage and pricing on cold/warm mobile and desktop; verify login, logout, checkout, dashboard and custom domain behavior.
- Compare LCP, FCP, INP, CLS, and network waterfall before and after deployment; test CMS publishing cache freshness. Target FCP <= 1s, LCP <= 2s, INP <= 200ms, warm navigation <= 300ms, homepage JS <= 150k gzip. Targets are not measurements.

The initial static shell is progressive enhancement, not full React SSR/hydration. A complete split of public/private entry graphs and full prerender of all public routes require browser regression and build verification; retain existing global MotionConfig accessibility behavior. Do not merge until CI passes. Site configuration carries maintenance mode, so this patch does not increase its cache lifetime. No auth, checkout, tenant permissions, or private cache policy changes.

## Follow-up
CI on d01303c: typecheck and build passed; unit test detected a browser cache-header contract change. Restored the original Cache-Control and retained separate Vercel-CDN-Cache-Control. CI measured homepage 301,490 gzip bytes, initial 185,517 bytes. Split showcase constants from the full detail renderer and defer thumbnail Supabase import; isolate admin/customer dashboard route definitions behind a dynamic module; add route-specific static first-paint HTML to build-generated public documents and browser tests with JS blocked. This is a static preview shell, not full SSR or hydration; dynamically generated blog/tenant routes are not prerendered. Performance budgets still require measurement; do not treat the 150 KB goal as achieved until CI reports it.

## Security and resilience follow-up
CI #288 passed all 846 application tests, the 5 CI scope tests, 2 design-intake tests, SQL and outreach/viewport checks. The newly published dependency audit flagged react-router 7.18.2 and cross-spawn 7.0.6. Raised the router lock to 7.18.5 and cross-spawn to 7.1.0 (same dependency ranges as upstream); verified checksums against public upstream lockfiles (wger-project/wger, pnpm/pnpm v12.25.1). The next npm ci and audit must validate tarballs and security. Also guarded storage failures before mount; distinguish pending, unavailable and actual missing catalogue items; removed forced vendor-ui aggregation to let Rollup optimise shared usage. No claim of final browser, deployment or bundle target until verified.

## Browser verification follow-up
CI #290 passed 847/847 application tests and npm audit reported zero vulnerabilities. Browser failures: the test server started Vite middleware in NODE_ENV=test instead of serving dist, so the interior HTML shells were not present; the first mobile header CTA was hidden by CSS; and replacement-capable marketing pages rendered built-in headings before a delayed published CMS response. Use production static serving for E2E_TEST, serve safe route-specific HTML documents without redirects, preserve the replacement-page CMS correctness gate while allowing the static introduction and header to paint, and keep the mobile CTA visible. The homepage remains nonblocking. Static interior introductions are separate from the main content landmark. All browser tests remain required; no bypass.
