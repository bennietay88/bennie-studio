# Local sales operating system — P0–P3 implementation

Scope: isolated local-sales-sprint-90-days branch only; do not merge into main or deploy the hosted app. Existing loopback owner authentication remains mandatory. No schema migrations, provider, routing, payment or hosted settings changes.

## Daily operation
1. Start the 90-day sprint home. Handle real inbound requests, urgent CRM tasks and replies before prospecting.
2. Open Sales operating system. Capture verified opportunities by channel, include source/reference, requested service, quote, next action and decision date. Use the CRM name selector or the customer inbox’s Open / create sales opportunity action; linked records open locally. The opportunity register is separate local planning data; it is not an automatic import of CRM prospects.
3. Use Next actions for overdue delivery, collection and later-stage sales. Review actual evidence before each action. Update the deal stage and record the outcome. Existing task manager handles shared CRM tasks.
4. Use current proposal preparation tools; record the reviewed proposal reference and agreed scope. Record unique payment evidence only for money already received. Won requires a positive agreed quote and at least one receipt; partial balances remain visible. Local receipt correction is not a customer refund.
5. Track delivery commitments, due date, outstanding balance and renewal dates. No new invoice, billing, or delivery provisioning is performed.
6. Review channel metrics, planning assumptions, weekly journal outcomes and controlled sales experiments. Weighted pipeline is an illustrative probability model. Local AI draft tools remain optional and human-reviewed; no autonomous agent sends messages.
7. Reconcile cash receipts and all costs into the separate daily sprint journal once. Opportunity cash and channel contribution are not a second ledger; never add them to the journal totals. Net contribution excludes shared costs unless explicitly recorded, and the journal is not audited profit.

## Local storage and backup
The owner-specific store ~/.config/bennie-studio/sales-operating-<owner-id>.json uses atomic replacement and a monotonic revision. The opportunity backup includes the owner identifier and store; restore is same-owner, validated, explicitly confirmed and preserves a pre-restore file. Sprint journal is separately exportable and restorable using private file backup. Keep files encrypted and never put them into the source archive. No hosted CRM backup or account credentials are included.

## Release verification
Run npm ci, npm run lint, node --import tsx --test tests/local-sales-sprint.test.ts tests/local-sales-operating.test.ts tests/local-outreach-workspace.test.ts, and the local fixture Vite build. Install only an exact reviewed branch source on the existing computer. Preserve the original folder and private worker.env; start using the existing launcher. Verify login, task navigation, saving and reloading a sample local deal, and backup export. Do not enable new sending or routing automatically.
