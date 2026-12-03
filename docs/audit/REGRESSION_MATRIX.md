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
