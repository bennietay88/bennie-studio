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


## Local browser workspace

The CLI worker is optional for day-to-day usage. This release adds a separate browser frontend at `http://127.0.0.1:4317` backed by a loopback-only Express server. It reuses the prospect explorer (including CSV upload/preview/duplicate detection), template editor, individual composer, bulk introductions/follow-ups, prospect conversation history, and saved follow-up plans. Dedicated local pages show the queue, inbox, follow-up tasks, and provider history. Changes use the same Supabase database and existing sales routes; the frontend sends no requests to Vercel for these supported workflows. Do not create a second Supabase project.

After the release prerequisites above are complete, install the repository on your trusted Mac and add two public browser settings to the existing private worker.env file:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=
```

The URL must exactly match `SUPABASE_URL` and `LOCAL_WORKER_PROJECT_REF`. The anon key must be the public anon JWT or publishable key, **not** the service role key. The rest of the private worker configuration from step 3 is still required. Keep the file outside the repository with chmod 600; never paste its contents into support chats or logs.

```sh
npm ci
node --env-file="$HOME/.config/bennie-studio/worker.env" scripts/start-local-outreach.mjs
```

The launcher builds a separate frontend with only the public configuration, then starts the local server on 127.0.0.1. Open http://127.0.0.1:4317 (or the explicitly configured LOCAL_OUTREACH_PORT). Sign in with the existing active Super Admin account. The server checks role and access token, Host, Origin, and socket address. It exposes only outreach-related APIs; cloud cron, billing, webhook, and secret management APIs are not exposed. Do not tunnel or expose it to the public internet. Ctrl+C stops the server.

Use Prospects & CSV upload → Import CSV for CSV files, including Excel exports saved as CSV. The existing importer validates fields, detects duplicate email/domain/business matches, scores the imported records and saves them to Supabase. The import does not imply marketing opt-in or send email. Unlike the hosted import, local imports deliberately skip automatic audit-job creation. Edit templates, prepare individual or bulk emails, review follow-up tasks and inbox, and explicitly approve sends. When local mode is active the requests are queued. On Dashboard & queue, refresh current queue status, type PROCESS APPROVED EMAILS and click Process next batch locally. The run is bounded and updates the same provider/CRM records; use the history and prospect conversation to reconcile results. Do not start another CLI worker concurrently. There is no automatic send loop, unattended daemon, or background retry in this release.

New website audits, preview generation, customer conversion, and design-dependent preview verification remain hosted capabilities. The local UI guards these actions rather than performing them implicitly. This phase is not an offline database or a standalone copy of all Bennie Studio modules. The browser workspace requires internet connectivity to Supabase, authentication and Resend. No production queue migration, mode activation, or real delivery is performed by the launcher. A separate CI fixture frontend build and regression tests cover its code; actual Mac installation, authenticated UI smoke testing and provider acceptance remain necessary before activating local mode.


## Portable double-click launcher

Download the reviewed repository source ZIP, extract the complete folder, and read `START HERE - Bennie Outreach.txt`. Install Node.js 26 once on each trusted computer. Double-click `Start Bennie Studio.command` (macOS; `Start Bennie Outreach.command` remains a compatibility shortcut) or `Start Bennie Outreach.cmd` (Windows); Linux can launch `Start Bennie Outreach.sh`. On the first run the launcher creates the private per-user worker.env with the current project URL and no secret values, opens it in the operating-system text editor, and exits. Complete the missing keys locally and relaunch. Existing valid worker.env files are reused. The portable launcher pins the Bennie Studio project and verifies the public key is not the service role key. Dependency installation uses the locked manifest and receives no application credentials. It reinstalls dependencies when the lockfile, OS, architecture or Node major changes. It opens the browser only after the child reports the loopback server has started. Keep the launcher open.

The source ZIP is portable, not a standalone signed binary. Native runtimes and dependencies are not bundled in this version. First installation needs internet, Node.js/npm and permission to write to the folder. Credentials remain in the current user's private configuration directory, not in the source archive. Moving to a different trusted computer requires configuring its keys separately. No production migration, sending, mode activation, or account rotation happens on startup. Full operational acceptance and native Mac/Windows double-click smoke tests remain outstanding.


## Opt-in local Day 0 / 4 / 10 automation and performance

The new **Campaign automation** page is disabled by default. Deploy the reviewed hosted release, roll out `supabase/rollout/studio_local_outreach.sql` and `supabase/rollout/outreach_three_arm_experiments.sql` against the intended project, confirm local mode, apply the evidence-first template pack, and verify provider routing before enabling. Do not activate against old hosted code. Existing campaigns, legacy drafts and experiment sends are not automatically enrolled. Owner enablement authorizes only newly approved local introductions after activation; an existing documented recipient permission is mandatory. Two safe pinned follow-ups are saved in the shared CRM, due four days after first submission and six days after the first follow-up submission. Actual due execution is conditional on delivery confirmation, recipient-local weekday 09:00–17:00, and current eligibility.

**Reply synchronization prerequisite:** the sales Reply-To must be a dedicated mailbox received by the same accessible Resend Receiving API. Send your own test message with subject `Bennie Outreach reply sync test` and enter its received-email UUID (within 24 hours). The full receiving key may be configured in the existing application integration vault or supplied as the existing local Resend fallback if it has receiving access. No credential values are bundled. A Hostinger-only mailbox cannot satisfy this check; configure and verify a genuinely monitored reply route before considering automatic delivery. Do not change the live reply address without reviewing mail routing. The scheduler reads bounded, complete inbound pages and actual outbound receipts, checks CRM inbound/suppression and current consent again before dispatch, and uses the actual RFC Message-ID for threading. Provider/reply/receipt uncertainty blocks sending. The rolling 24-hour ceiling is for automatic follow-up attempts only, max 20 across workers through the existing database quota counter; it does not increase provider limits. Only GB, MY and SG have unambiguous supported country-level timezones; other jurisdictions remain manual. Keep the machine online and awake. The loop runs locally, roughly once per minute; an offline computer does not send. Pause retains pending stages; stop cancels unsent automatic stages. Already-started provider requests cannot be recalled. Any safety or provider failure requiring review pauses the automatic policy. Reconcile uncertain delivery before resuming. Never retry a claimed uncertain send automatically.

Optional macOS login startup: after first-run installation succeeds, use `Configure Login Startup.command` to create the single per-user LaunchAgent for the next login and the same command with `REMOVE` to disable it. The older `Enable Bennie Outreach Login.command` and `Remove Bennie Outreach Login.command` remain compatibility shortcuts to this same installer; they no longer create a separate LaunchAgent. Installing or removing login startup does not activate a campaign or immediately start another server. An already-active approved campaign can resume eligible work at next login. Move the folder only after removing login startup; reinstall from its new path.

**Performance & experiments** loads the shared report on demand. Select country/industry, create A/B/C draft experiments, assign eligible contacts deterministically, activate only once every arm has an assignment, preview exact assigned copy, and explicitly approve an individual email into the local queue. Experimental introductions remain manual follow-up only in this release. Existing two-arm experiments retain their assignments. The new version-cohort report uses Stripe-verified positive payment amounts, unique converted businesses, unambiguous initial template revision or explicit valid message link, and deduplicated provider payment keys. Recorded spend and recorded CAC appear only for exclusively attributed campaigns with recorded cost evidence. Mixed or unavailable costs are not a complete acquisition cost; do not compare currencies. Proposal handling and payment verification retain the hosted sales workflows. No emails, production migrations, campaign enablement, login installation, or production deployment were performed as part of development. CI and real provider/mailbox acceptance are release prerequisites.

## Unified Bennie Studio and Resources local owner workspace

The local browser workspace at `http://127.0.0.1:4317` now includes the Bennie Studio operating areas and a dedicated Bennie Resources command centre at `/admin/resources`. It remains a separate loopback-only application. The hosted Studio and Resources services remain the systems of record; local task notes, campaign drafts, search imports, snapshots and activity remain in the existing private local owner store and the same Supabase project where the existing workflows already use it. No second Supabase project or public local-server exposure is introduced.

### Double-click launch and dependency validation

On macOS, use `Start Bennie Studio.command`. The older `Start Bennie Outreach.command` remains as a compatibility shortcut. Both call `scripts/portable-outreach.mjs`. The launcher checks Node.js 26, npm 10 or newer, the exact Supabase project, the public browser key type, private configuration permissions, and the required dependency tree. It compares the lockfile/platform/architecture fingerprint, runs `npm ci --include=dev` when the install is missing or incomplete, verifies the dependencies again, and only then invokes the isolated local frontend build and loopback server. The browser bundle receives the public Supabase key only; the service-role and provider credentials remain in the private server process. The launcher opens the browser only after the server announces readiness. Startup does not start an outreach batch, enable a scheduler, publish content or activate a campaign.

The private configuration remains at `~/.config/bennie-studio/worker.env` with restricted file permissions. The local app remains pinned to the already configured Studio Supabase project. No key values belong in the repository, the browser bundle, screenshots, diagnostic output or support messages.

### Bennie Resources operating console

The Resources screen combines the pre-existing local preparation tools with a bounded authenticated read-only snapshot from `https://resources.bennietay.com`. It adds:
- **Attribution:** first-party click match status, unmatched and unattributed commission records, and bounded coverage indicators. A click match is not merchant attribution or payment proof.
- **Article calendar:** hosted article metadata, status, scheduled/published dates and revision number. The local app can create review tasks; hosted article editing, scheduling and publishing stay in Resources.
- **Affiliate partners:** partner catalogue, configured referral link, owner/account acceptance evidence, reviewed contract status and sampled approved/paid commission values. Public programme terms never count as the owner's contract.
- **Leads and delivery:** aggregate free-resource delivery states and paid-product lifecycle totals. Subscriber email addresses, consent records and message bodies are not copied to the local snapshot.
- **SEO workbench:** Search Console opportunities, freshness, organic issue list, answer-readiness checks and measured page evidence. Missing or stale evidence remains unknown.
- **Products and fulfilment:** existing offer references, reported order evidence, current checkout/archive readiness, and delivery exceptions.

The new panels are read-only for hosted Resources. They create private local review tasks for items that need attention. The existing explicit campaign-handoff path is still separately confirmed against the hosted campaign copy and destination. No new local endpoint can set merchant commissions to paid, publish articles, change hosted schedule dates, retry customer email, alter suppression/consent, modify products/prices, activate payment or spend.

The Resources operating snapshot is fetched through a fixed-origin allowlist using the existing short-lived Resources admin bearer token. Only allowlisted GET endpoints are used for this snapshot; each domain is bounded and sanitized before it is written to the private local file. A failed optional panel is marked unavailable without discarding a successful base financial snapshot. The bearer token is held in memory for the request/session and is not added to local records or exported backups.

### Local app update procedure

Update the Studio repository on the trusted computer with a reviewed release, then double-click `Start Bennie Studio.command`. The launcher owns dependency validation and installation; users should not manually run `npm ci`, rebuild with a different Vite config, or reuse `node_modules` from another operating system. Preserve the existing private worker.env file during source updates. The source folder must remain writable and internet access is needed for first install, authentication and hosted reads.

The Resources dashboard is an operating overview, not a merchant payout reconciliation replacement or an offline replica of the Resources admin. Always confirm original merchant statements, actual paid states, publication records, SMTP receipts and payment records in their authoritative hosted workflows before marking consequential local work complete.
