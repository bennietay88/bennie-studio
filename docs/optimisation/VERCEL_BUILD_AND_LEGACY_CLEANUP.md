# Vercel build and legacy check cleanup

## Change

- Vercel now runs the normal production asset and server build (`npm run build`) instead of duplicating typecheck, the complete release test suite, and dependency audit in the deployment build.
- TypeScript, release tests, dependency audit, and browser checks remain in GitHub Actions (`.github/workflows/ci.yml`). The Vercel deploy does not replace those checks.
- Vercel excludes tests, browser specs, docs, and workflow files from its build upload. They remain in GitHub and CI.
- Updated stale regression checks to match the current preview-led 48/72-hour cadence and the homepage's actual signup/managed-service CTAs and commercial pricing hook. The full CI run also found the shared local workspace-lock module missing from the online tree; restoring the tested module repairs the offline startup checks without changing server behavior.
- Production homepage, email sequence behavior, server routes, and stored records were not removed or modified as part of this cleanup.

## Evidence and limits

- Vercel deployment `dpl_CWwxJUKVpoMXSh1nuE7noLgunLdo` spent 5:03 cloning before installing and building; its old command also ran `npm run test:release` and `npm audit`. The observed end-to-end failure was caused by stale assertions.
- The GitHub tree is about 40.3 MB across 1,544 files and the repository reports about 88.7 MB. `.vercelignore` is applied after the Git clone, so excluding files there reduces Vercel build input but cannot shorten the already observed clone phase or purge old Git history.
- Asset candidates and older git objects were retained: no safe removal evidence was available for referenced images, saved site content, redirects, or historical records. History rewriting is not part of this change.

## Verification

- Vercel build configuration uses the existing `build` script, which runs Vite production output, the bundle budget audit, and the server bundle build.
- GitHub Actions continues to run `npm run lint`, `npm run build`, release tests, the dependency audit, and scoped browser checks on source changes.
- The first optimized Vercel deployment reached Ready in about two minutes and is assigned to app.bennietay.com. GitHub CI exposed stale CTA/cadence assertions and a missing offline lock module; those follow-up fixes are being verified in CI and a new Vercel deployment.
