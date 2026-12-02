# P0 production closure — 2026-12-02

> Historical checkpoint: the deployment SHA and 847-test count below describe an earlier state and are superseded. Current Production is deployment `dpl_8MFeH1UGJRsmH9aXSAxLGrGienj8`, Ready on `main` at `91d445dc12e3916085eec4043e03118f8dc90b04`; Vercel reports its check passed. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for current live checks and unresolved client-readiness gates.

## Production baseline
- Vercel team bennie7, project bennietay-studio, live alias app.bennietay.com.
- Live deployment dpl_AGP4zaAw7WkCZY8c3NSCEj1k21M6 is Git-linked to main at d02ef624655b2f2dfac36545847c03a9362f6982.
- Build logs: 847 passed, 0 failed, zero dependency vulnerabilities. Previous CLI deployment dpl_FTQuvrRmV6orxs8ropUjGGUN35Xx reported 1,021 tests. The production-build commands differ (explicit tests/*.test.ts versus npm test); compare exact test discovery and source differences before treating the counts as equivalent.
- Runtime error/fatal query returned no entries in the queried 30-minute window; not a full functional or load test.

## Applied database change
Migration 20261202012103_p0_remove_unrestricted_public_lead_insert removes the unconditional public INSERT policy and anonymous table INSERT privilege. Post-application checks confirmed anonymous INSERT false, legacy policy absent, service_role INSERT true, and authenticated CRM UPDATE/DELETE retained. Authenticated INSERT remains subject to existing tenant/super-admin RLS policies for backward compatibility. Known website, CRM, webhook and interaction intake routes use service-role server handlers. No customer rows were modified.

## Remaining P0 release gates
- Verify previous CLI-only changes preserved in Git-linked main, including API entrypoint, package files, and any additional test suites.
- Run the complete authenticated customer journey with two isolated test tenants and verify lead capture after migration; do not use real customer records as fixtures.
- Run Stripe test-mode checkout, failed payment/recovery, cancellation and idempotency/refund lifecycle. The connected account is live-only; do not perform test charges there.
- Validate the six earlier Architecture V2 migrations transactionally in isolated fixtures, not just via catalog checks.
- Review remaining Supabase advisor findings individually.
- Do not mark P0 complete until all acceptance evidence is recorded. Do not promote an older CLI snapshot or trigger unnecessary repeat builds.
