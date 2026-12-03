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
