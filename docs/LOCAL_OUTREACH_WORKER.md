# Local outreach worker (phase 1)
 
The hosted application retains its current screens, authentication, billing, lead/customer delivery, webhooks and CRM. In local mode the existing direct prospect email buttons enqueue explicit operator requests. Existing approved prospect-only sales messages are excluded from cloud dispatch and may be processed locally with explicit confirmation. The same sales engine writes provider receipts, prospect status, follow-up drafts, tasks and other CRM state to the same Supabase database. Resend remains the current actual sales provider; no provider switching or SMTP changes in this phase.
 
## Release and safety prerequisites
 
1. Verify all CI checks and apply `supabase/rollout/studio_local_outreach.sql` to the intended database before activating local mode. Verify service-role-only table grants, RLS and unique indexes. Deploy the reviewed cloud code first; do not activate against a previous release.
2. Keep cloud mode (default) during installation and read-only checking. Only use a trusted, disk-encrypted machine, with restricted local filesystem permissions; the server role key is highly privileged. Never put it into a browser build, shell history, log, screenshot or Git. Use existing application-managed Resend sales credentials if assigned; otherwise configure the same fallback privately. The application continues to use its existing cloud configuration.
3. Prepare a private file outside the repo, e.g. `~/.config/bennie-studio/worker.env` with mode 600. Set `NODE_ENV=production`, `APP_CONFIG_PROFILE=production`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LOCAL_WORKER_PROJECT_REF` (exact intended ref), and only if needed `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SALES_REPLY_TO`. No secret values are included in this repository. Use commercial-permitted hosting and follow provider/recipient rules; this is a portability/efficiency design, not account or quota circumvention.
4. Install dependencies with `npm ci` on Node 26. A local read-only check (does not send or test provider delivery) is:
 
```sh
node --env-file="$HOME/.config/bennie-studio/worker.env" --import tsx scripts/local-outreach-worker.ts --check
```
 
5. During a controlled maintenance window, stop all outreach operations and scheduled sales dispatch, drain in-flight sends, and verify old deployment endpoints cannot process outreach. Do not run multiple hosts against the same production database. Once the verified release is serving production and no cloud sends remain in flight, explicitly select local:
 
```sh
node --env-file="$HOME/.config/bennie-studio/worker.env" --import tsx scripts/local-outreach-worker.ts --enable-local --confirm-drained-and-deployed
```
 
6. Approve exact recipients and copy in the normal prospect screens. Local queue status appears on Sales Pipeline; the bulk CSV distinguishes queued from submitted. In local mode no provider acceptance is claimed on queueing. A manually confirmed batch processes up to five direct requests:
 
```sh
node --env-file="$HOME/.config/bennie-studio/worker.env" --import tsx scripts/local-outreach-worker.ts --run --confirm-approved-delivery
```
 
Add `--include-approved` only to also process up to five previously approved due prospect-only messages. No generic new-campaign generation, new permission, auto-retry, or bypass of suppression/cadence. The worker refuses CI/Vercel or mismatched DB, rechecks active actor, live contact, suppression and eligibility using the existing engine; request claims are compare-and-swap, provider idempotency retained. It reports local CPU milliseconds. When offline jobs remain pending. Requests older than 24 hours are failed for review. A processing record after crash is not automatically reset; reconcile the actual sales_messages record and provider before operator-directed resolution. Failed/uncertain jobs are never blindly retried; terminal payloads cleared. Provider quota/auth/uncertain failures stop remaining direct jobs.
 
## Rollback
 
Stop local execution and submissions, reconcile every queued/processing record and in-flight sales message, verify receipts, then run `--enable-cloud --confirm-drained-and-deployed`. Cloud mode never silently takes over local requests. The mode switch is an operator-controlled maintenance action, not a distributed live-migration lock. Preserve the table and provider history. Do not toggle mode during concurrent sending. No automated local scheduler or heartbeat service is installed by this phase; check queue status manually. No real provider acceptance test has been run. Site audits, crawler, design generation, AI processing, SMTP pooling and workload router beyond prospect email are subsequent phases.
