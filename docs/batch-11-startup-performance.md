# Batch 11 — startup and rendering performance

Baseline production commit: 7773107704b328e461912e8922bd4b4b62bedf81. Observed CMS server duration: 659 ms; site config: 675 ms (one request each, not browser timings).

Changes: remove data promises from public lazy route loaders; use component-level published content hooks; provide a static, linked homepage first-paint shell; remove it on React route commit; preserve protected route loading and server-authoritative pricing; defer anonymous public auth session bootstrap and lazy-load Sentry; move testimonial Supabase import into its effect; opt anonymous published CMS/showcase responses into short CDN caching; report the entire homepage JS closure.

## Verification
- npm run production-build
- npx playwright test e2e/public-startup-performance.spec.ts --project=chromium-desktop --project=mobile-chromium
- Verify delayed, failed and overridden CMS responses; verify homepage and pricing on cold/warm mobile and desktop; verify login, logout, checkout, dashboard and custom domain behavior.
- Compare LCP, FCP, INP, CLS, and network waterfall before and after deployment; test CMS publishing cache freshness. Target FCP <= 1s, LCP <= 2s, INP <= 200ms, warm navigation <= 300ms, homepage JS <= 150k gzip. Targets are not measurements.

The initial static shell is progressive enhancement, not full React SSR/hydration. A complete split of public/private entry graphs and full prerender of all public routes require browser regression and build verification; retain existing global MotionConfig accessibility behavior. Do not merge until CI passes. Site configuration carries maintenance mode, so this patch does not increase its cache lifetime. No auth, checkout, tenant permissions, or private cache policy changes.
