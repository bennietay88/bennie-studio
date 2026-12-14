# Commercial operating audit — 14 December 2026

Purpose: operate the consolidated Studio as a business, not as a collection of modules. This is a read-only aggregate production snapshot except for one missing internal response task recovered for an existing legacy enquiry. No outreach or payment was initiated.

## Verified baseline
- 1,494 active outbound prospect records: 1,491 contacted, 3 marked replied.
- Five new inbound enquiries, zero first responses recorded. Four had response tasks; one historical phone-only SiteFoundry enquiry lacked one. Recovered one deterministic internal manual-review response task; missing response tasks now zero.
- Before recovery: 1,344 overdue open sales tasks, of which 1,324 low-priority follow-ups, 13 high-priority reply-reconciliation tasks, four high-priority inbound responses and three high-priority reply tasks. After recovery there is one additional high-priority task. These are tasks, not unique people.
- Last 30 days: 3,118 outbound messages with provider-accepted timestamp; 2,150 delivery-confirmed; 191 bounced; two complaint records; 772 delivery-unconfirmed or uncertain. Delivery state categories are not all mutually reconcilable with accepted timestamps, and receiving-server confirmation is not inbox placement.
- Fifteen inbound email records: three automatic replies, two delivery notices, eight unknown and two manual-review classifications. None of the ten non-automatic records is yet a verified positive sales reply by classification.
- No booked calls, proposals, orders, converted prospects, active Stripe-linked customer services or finance ledger records. Two businesses marked active subscription are not evidence of live recurring revenue. One failed Stripe webhook needs investigation.
- No project, delivery task, customer approval, support ticket or monthly update records; one completed onboarding session. This means operational validation is still required, not that all support/delivery SLAs are met.
- Last 30 days of tracking: 97 pricing_view, 88 plan_viewed, 64 preview_start, 28 managed_website_review_viewed, 14 plan_selected, six checkout_started and one platform_lead_submitted. These are events, not unique visitors or a same-cohort conversion funnel.

## Commercial priorities
1. **Acquisition**: Work the 21 high-priority actions (after recovery) before sending more cold email. Review all five enquiries and all ambiguous replies. Record actual response, relevance, lawful contact eligibility, next action, and due date; do not mark replies qualified automatically. Review suppressions, bounce causes, mailbox acceptance vs delivery, and the 1,324 low-priority follow-ups before any new outreach batch. Measure positive replies and qualified opportunities per distinct contacted eligible prospect, then proposal and paid-customer attribution.
2. **Fulfilment**: Use existing Service Projects, Client Handover, Operations Control, launch readiness, monthly update queue and new native custom-project lifecycle. Before first customer, complete isolated managed-website and MYR custom deposit/full-payment scenarios, owner assignment, onboarding facts/assets, QA, customer approval, balance, domain and handover evidence. Native custom delivery is manual, not automatic WordPress provisioning. Measure actual first draft, approval and launch cycle times; record human time separately.
3. **Support**: Use Support Desk and Update Queue. Test tenant isolation, customer ticket creation, staff reply, notification, status changes and closure; check scope/allowance handling and escalation for managed service. Zero tickets is no SLA evidence. Set clear published expectations only after delivery capacity and notification channels are validated.
4. **Monetization**: Keep managed website subscriptions and MYR custom projects as the initial commercial paths. Validate real Stripe sandbox checkout, paid and refund webhooks, settlement, ledger, onboarding and cancellation. Never infer MRR from plan labels, accepted proposals or webhook counts. Collect delivery hours, direct hosting/provider costs, and attributed acquisition costs before CAC, margin or LTV estimates. Keep international/Shopify/agency scope quote-led until individual payment and fulfilment parity is proven.

## Implemented in this change
- Existing sales/revenue screens use complete, bounded paginated reads rather than silently truncated REST queries; counts missing or above the scan bound are unavailable rather than falsely zero.
- Consistent all-age missing-response predicate and deterministic recovery ID; separate unclassified reply count from verified human intent.
- Acquisition urgency, active delivery projects/tasks, pending approvals, open support/update requests, posted income record count, finance review count and failed webhooks in existing Sales Pipeline, with direct links to relevant workspaces.
- High-priority follow-up link opens the filtered queue. Owner overview labels accepted proposals as acceptance, not revenue.
- No separate CRM, dashboard product, database table or automatic send/charge. A bounded scan is not a transactional snapshot; for higher volume replace it with reviewed aggregate SQL/RPC.

## Release acceptance
CI and exact production deployment verification are required. Payment activation requires real isolated Stripe and webhook tests, not just mocked tests. Retain legacy SiteFoundry transactional, customer portal, language-specific and other unproven service paths and financial records until reconciliation and route parity. Do not retire independent resources, FlowBill or unrelated infrastructure.
