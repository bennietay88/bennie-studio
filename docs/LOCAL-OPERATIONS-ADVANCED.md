# Bennie Studio Local Operations Center — advanced release

## Requirements and startup
- macOS or another supported Node 26 desktop. Existing private worker.env is reused; keys are never included in the release archive.
- Open Start Bennie Outreach.command. First start installs locked npm dependencies. Choose the Operations Center to inspect and enable internal routing. Existing enabled/paused preference persists.
- Optional: Install Local Browser.command installs Chromium for PNG captures and local PDF documents. Captures are static, scripts disabled and same-origin assets only; results can differ from live dynamic pages.
- Optional: Configure Login Startup.command installs/removes the single user-owned macOS LaunchAgent. Close the existing running workspace before installing and retain the app folder. The installer also removes the older Bennie Outreach LaunchAgent identifier to prevent duplicate login starts. The login worker respects existing settings and campaign policy.
- Optional: install Ollama and a genuinely local model, then use Detect installed models in Research, documents & finance. Cloud-tagged/remote model entries are excluded. Drafts are editable and never auto-published.
- Optional: Backup Database.command uses a compatible pg_dump/pg_restore client with a password prompt; verified private public-schema archive, not a complete disaster-recovery backup. Auth, Vault, storage objects, roles and external provider data are excluded. Use encrypted disk storage.

## Workload routing
- Local internal audits, source research, bounded public directory website discovery (reviewed exports only; no contact scraping), CSV intake and eligible deterministic preview generation.
- Fenced v2 internal audit publication atomically stores the report, history and prospect link. Interrupted v2 audit attempts may be recovered after 20 minutes; old/design/email attempts are not silently retried.
- Customer requested audits remain online-only jobs. If a healthy local worker and QStash are available, hosted dispatch receives a bounded 25-second opportunity for local precomputation. The hosted worker executes regardless, reuses a verified cached report when available, or performs the normal audit. Without QStash/local heartbeat, the original hosted dispatch is immediate. Customer report delivery and inbound webhooks always remain online.
- Existing verified local campaign intent can perform one internal mailbox probe, then activate only with confirmed receipt and single active owner. Automated follow-ups require active policy, verified current permission, delivered prior message, fresh mailbox verification, no suppression/reply and daily limits. No historical batch enrollment. Hosted automatic delivery excludes local-only stages before limit. Manual prospect sends remain independent.
- Finance CSV shows recorded transaction amounts separately by currency/type/status, not audited profit. PDF and local AI drafts require human review. No payments or customer records are mutated by these tools.

## Release ordering
Run full CI including browser and migration checks. Apply both new migrations (fenced recovery, customer precompute) before promoting the hosted code. Keep local routing disabled until the verified app is launched. Verify one report and customer fallback path before increasing throughput. Package exact approved commit, exclude credentials, set all .command launchers executable. The package is a source-based launcher, not a signed standalone macOS application or automatic updater.
