# Portable configuration release acceptance

## Runtime ownership
- Bennie Studio production uses the shared Supabase database, dedicated Vault registries, and explicitly allowlisted consumers.
- Vercel production, preview and development scopes remain distinct. Project profiles store identifiers and labels only; no Vercel access tokens are persisted.
- Portfolio, Resources, Sitefoundry and Book Funnels can be saved and compared in the Vercel migration manager. Their own runtime code is not changed by saving a project profile.
- Legacy Resend/Hostinger provider settings, merchant-owned Stripe credentials, signing-state secrets, and infrastructure bootstrap keys remain separate. Do not assume an encrypted managed backup contains them.

## Static audit
Run `node scripts/audit-runtime-env.mjs` from the repository root. The script prints only literal variable names and file paths; it does not read or print values. Compare with the live Vercel inventory and review dynamic references, build settings, scripts and external services separately.

## Safe transfer
1. Export the live source inventory and scan the destination; retain the old project and deployment.
2. Configure destination Supabase connection, authentication, cron, abuse protection, Vercel domain configuration and build settings.
3. If retaining the Supabase project, existing Vault data persists. If changing database projects, download a managed encrypted backup via MFA. Keep a separate offline passphrase. Restore only missing records; credentials are staged disabled, and email overrides apply immediately. Existing entries cause the transaction to reject. This backup excludes provider-specific email accounts, merchant keys, Vercel-only values, and bootstrap keys.
4. Adopt or activate each credential only after checking the correct provider and environment. Verify model-list access, a representative AI workflow, Stripe account identity and payment flow, webhook deliveries, email sending/receiving and scheduled jobs. Provider-side rotation must be coordinated before replacing signing secrets.
5. Stage and verify a destination production deployment. Verify custom domain and auth redirect configuration. Switch traffic only after acceptance, preserve rollback.
6. Remove source fallbacks only when each runtime dependency is audited, live verification succeeds, and an independent recovery credential remains accessible. Never remove required Supabase bootstrap credentials or infrastructure keys.

## Release gates
- Typecheck, unit/regression suite, secret-history scan, browser E2E, dependency audit, migration privileges.
- Confirm production domain is assigned to the intended project and commit.
- Credential changes and transfer operations must be exercised by an authorized MFA session; CI fixture success alone does not establish live credential adoption, payment continuity or full migration readiness.
