# Security and stability remediation — baseline d1910753

This is an initial source-level remediation change set, not a security certification. No production data or credentials were used.

| Batch | Changes in this patch | Remaining verification |
|---|---|---|
| S0 | Production repo and deployed SHA identified; security notes updated | Complete route and RLS inventory |
| S1 | Strict bearer parsing, disabled-profile dashboard gate, explicit prospect preview binding and owner check | Full authenticated role and cross-tenant matrix; legacy preview compatibility |
| S2 | Structured request logs use route templates; raw exception messages reduced; Sentry request/user/breadcrumbs removed | Whole repo secret history, provider logs, frontend telemetry, repository visibility |
| S3 | Shared-store fail-closed scopes expanded; CSP parity; bounded preview expiry; redirect streams released and streamed audit bodies capped at 4 MiB | Full API and effective browser CSP testing |
| S4 | Reviewed existing Stripe event-claim and AI request-queue controls | Live test-mode billing, refunds, idempotency, reconciliation |
| S5 | Homepage smoke metadata corrected; real authenticated dashboard API smoke assertions added | Full UI and workflow regression |
| S6 | Reviewed existing async AI lease recovery; preview write errors now propagated | Apply and test optional webhook idempotency migration; outage injection; provider integration tests |
| S7 | Review identified large API entry and repository fragmentation; no broad rewrite | Architecture graph, performance measurements, dead-code proof |
| S8 | Focused regression tests added; existing CI reuse unchanged | Run full CI, dependency/secret scans and SQL regression |
| S9 | No production deploy or destructive operation performed | Successful CI, isolated acceptance, migration state and production verification |

## Compatibility and safety

Unbound or converted sales previews return 404 rather than risk returning an unrelated site. New or republished sales previews expire after 90 days; historical links with explicit bindings but no expiry retain existing behaviour until migration is planned. Republish a legitimate preview that needs repair. Do not assume the website-only public route is covered by the share expiry. Existing prospect links remain a release-acceptance item.

An additive, nullable lead webhook idempotency migration and unique index are included. Apply only after migration rehearsal and before using Idempotency-Key. Legacy callers without a key continue to work; deduplication is not guaranteed for those callers, and deleting a lead removes its marker. Reusing the same key requires an identical normalized request body. No live production migration or deployment was performed. Tests added in this patch require execution. No production credentials are stored in this document.

## Read-only production database audit (2026-12-03)

The connected website-builder project has 181 public and 5 internal-pilot tables, all with RLS enabled. 38 RLS-without-policy INFO notices (33 public, 5 internal); the 33 public tables have no anon/authenticated SELECT grant. Six signed-in SECURITY DEFINER warnings correspond to prospect archive/list/restore/delete RPCs with explicit authorization guards; reviewed definitions call active-role permission helpers (permanent deletion is super-admin-only). Retain intentional RPC access pending isolated denial tests. Leaked-password protection is disabled; enable it through the Auth settings if the plan supports it before commercial release. Performance advisors: 74 unindexed foreign keys, 165 unused indexes and 400 overlapping permissive-policy warnings. These are workload/maintenance candidates, not proof of a security breach. Avoid bulk index removal or policy rewrites without measured evidence.

Production schema inspection confirmed lead-webhook column mismatches (legacy full_name, phone_number and metadata did not exist); corrected to name, phone and raw_fields, with a fixed integration source and nested caller metadata. Key expiry now enforced. Aggregate read-only query found zero sales_preview leads at inspection time; no existing sales-preview rows required migration then. Capability-token rows no longer permit internal-ID fallback. Sales preview staff routes now require a sales/prospects permission. Browser/server Sentry tracing is temporarily disabled to avoid URL capability leakage until tested span sanitization is implemented. Redacted Gitleaks history scanning added to full CI; result pending. No actual credentials were returned or printed.

Prior CI on cafb478d: locked dependencies, typecheck, build, release tests, npm audit (0 vulnerabilities), disposable PostgreSQL gate passed. Browser shards 1, 3 and 4 passed; shard 2 was running at last observation. A new tree requires fresh verification; prior pass results do not certify the new tree.

## Verification update — 2026-12-03

CI run 47053670787 on c3bcb261: scope and multi-site SQL passed. Gitleaks scanned 1,821 reachable commits and reported 50 findings; the job failed before compilation, build, unit tests and dependency audit, so the browser suite was not executed. These are unclassified findings, not confirmed unique active credentials. Keep the release blocked. Secret scanning now runs independently from code verification; the final aggregate gate still requires a passing scan. Only aggregate counts by rule may appear in public CI output, never the raw report or secret locations. Classify locally in an authorized secure environment, revoke/rotate genuine credentials with the owner, and plan any history rewrite separately. No allowlist or failure suppression is introduced. The dedicated lead webhook SQL rehearsal is now wired into CI (previous multi-site SQL pass did not prove that migration).

## Historical credential review — 2026-12-03

The 50 generic-rule detections are now classified: 49 copies of one third-party public browser map configuration in removed scraped HTML and one prose false positive. Exact historical fingerprints are recorded in .gitleaksignore; no secret values are recorded. Provider permissions are unverified; this is limited acceptance of historical third-party client configuration, not approval to use the key. An isolated Gitleaks v8.30.1 rescan passed with these exceptions and a fresh synthetic credential negative control was still detected. New findings remain blocking. Run 47057694545 passed functional verification, disposable PostgreSQL including Stripe concurrent claims, and all four browser shards, with only the history gate failing. New CI must verify this change; no merge/deployment or live schema changes performed.
