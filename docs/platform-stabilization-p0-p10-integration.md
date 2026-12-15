# Platform stabilization: integrated workspace increment

Baseline: main 790e1ea (PR #116). This increment reuses existing workspaces; no new top-level pages, provider activation, data backfill, or database schema change.

| Phase | Current increment | Acceptance gate |
| --- | --- | --- |
| P0 | Cross-reference existing `final-feature-verification-matrix.md` and `operating-system-implementation-matrix.md`; inspect actual routes and data sources below | Rebuild architecture inventory and complete authenticated feature-by-feature checks |
| P1 | Fix false-zero summary responses, missing business data, failed finance and approval reads, stale session state, false success on denied lead writes | CI and production smoke |
| P2 | Tenant context must match authenticated profile; reject noncustomer summary roles; booking mutation and manual lead creation match existing API roles | Live RLS/API checks and remaining legacy capability callers |
| P3 | Existing navigation groups; add missing approval destination for staff/client; mount advanced operation panels only when open | Desktop/mobile navigation tests |
| P4 | Link customer approvals/updates/support to existing queues; connect admin priority actions to deals, projects, updates, finance | Isolated persisted lead -> proposal -> provider payment -> delivery; atomic approval/update handoff and customer enquiry notification acceptance |
| P5 | Existing Business Command Centre extended with operational priorities | Verify actual saved queues in admin session |
| P6 | Customer Admin sees current service action queue and authoritative update allowance | Verify allowance RPC and published reports |
| P7 | Staff/client receive actionable approval and update links rather than only administrator setup prompts; appointment controls respect server policy | Authenticated role-specific acceptance |
| P8 | Server summary rejects failed sources; tracked actions separated from real leads; finance period/currency/provisional indicators; no fake local action persistence | Reconcile actual ledger/provider receipts, cost and FX; month-close verification |
| P9 | Extend dashboard summary unit and customer approval browser regressions; use existing full CI | Require green CI on exact release tree |
| P10 | Normal Git integration release | Merge only after CI; verify Vercel READY, production alias, runtime logs and authenticated smoke |

## Source-of-truth linkage

- Acquisition: `/admin/crm`, `/admin/inbound_leads`, `/admin/overdue_followups`, `/admin/proposals_deals`; existing server proposal, payment, prospect and onboarding routes.
- Delivery: `/admin/projects`, `/admin/update_requests`, `/dashboard/approvals`, `/dashboard/update-requests`; existing approval response endpoint and update allowance RPC.
- Support: `/admin/support`, `/dashboard/support`; authenticated user ticket records.
- Finance: `/admin/finance`, `/api/admin/finance/summary`, `finance_period_summary`; exclude unresolved FX and distinguish provisional profit from verified cash.
- Customer metrics: `/api/dashboard/summary/:businessId`; authorize tenant and role before accessing scoped records. A failed required read is unavailable, not zero.
- Auth: `AuthContext`, `ProtectedRoute`, existing server access guards and RLS. UI controls supplement, not replace, server permissions.

No fixture-only result establishes live payment, email, domain, publish, or database persistence acceptance. Do not enable commercial switches, send email, charge cards, or write production test records merely to pass verification. Record acceptance evidence in an isolated environment first.
