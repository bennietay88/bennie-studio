# Regression matrix — S5/S8

| Area | Automated coverage introduced or reviewed | Status |
|---|---|---|
| Authorization | Strict bearer parser; disabled dashboard account; cross-tenant dashboard smoke | Added, pending execution |
| Prospect previews | Explicit website binding, unowned prospect, published status, revocation, expiry | Added, pending execution |
| Abuse controls | Fail-closed shared-store tests for preview, leads and AI | Added, pending execution |
| Audit resource cap | Streamed byte-budget regression | Added, pending execution |
| Webhook deduplication | Retry, conflicting body, invalid header, DB unique index, server-owned field guard | Added, pending execution |
| Public smoke | Updated expected homepage metadata | Added, pending execution |
| Billing and AI wallet | Existing Stripe event claim, credit and queue suites | Existing, pending execution on this tree |
| UI/navigation | Existing desktop/mobile Playwright suite | Pending full run |
| Database isolation | Existing SQL tests plus lead idempotency fixture | Pending full run and production policy inspection |
| Production | Read-only deployment and authenticated controlled fixtures | Pending deployment, not tested |

No test is considered passed until actual results are recorded. Do not certify OWASP compliance from source review alone.


## Follow-up checks added

- Webhook actual production column mapping, source spoofing, nested metadata and expired/malformed key rejection.
- Explicit sales share token cannot be bypassed using internal preview identifier.
- Sales staff permission requirement for preview creation/publishing.
- Redacted full reachable-history credential scan on full CI runs.
- SQL fixture now exercises actual webhook lead column names.

Pending execution on the follow-up tree.


Latest completed run 47053670787: scope and existing multi-site SQL passed; credential scan failed (50 findings); compile, unit, dependency and browser steps were not reached. Dedicated webhook SQL migration rehearsal is newly wired into CI and remains pending. No tests are marked passed for the new tree until execution results are available.


P1 evidence: run 47056504064 on 34da06c3 passed 1,000/1,000 unit/regression tests, build, typecheck, zero npm vulnerabilities, and disposable PostgreSQL. New independent SQL connection concurrency checks and staging tenant harness are added and must be executed before claiming their results. No actual Stripe test-mode payment or separate hosted staging tenant verification was performed.
