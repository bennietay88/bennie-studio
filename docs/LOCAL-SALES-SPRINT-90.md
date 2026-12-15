# 90-day local sales sprint

15 December 2026 through 14 March 2027 inclusive, Malaysia time. Local workspace only; no hosted release or database schema change.

- Default home: sales sprint; existing command center, customer requests, local delivery repair, prospect inbox and tools remain available.
- Task manager: 25-row server-side pages, exact task counts, title/notes search, status/type/priority/due filters, direct local CRM links, notes/due/priority updates, safe close/reopen with existing CRM APIs. Requested review closure remains provider-evidence controlled.
- Live daily counts: provider accepted and delivery-confirmed emails (different metrics), classified human inbound replies and new enquiries. Current urgent/open/overdue counts are not historical snapshots. Unavailable data is not zero.
- Daily manually confirmed activity, checklist, cash receipts less refunds, fees and operating costs, receipt/FX evidence, notes and calendar. Exclude salary. December opening balance 1–14 Dec separately reconciled. Net contribution is not audited accounting profit. No automatic ledger write, no automated email, no new permission or routing switch.
- December USD 2,000 and January USD 5,000 goals. February USD 5,000 and March 1–14 USD 2,258.06 are provisional planning assumptions; suggested activity targets are not quotas or permission to contact.
- Journal saved locally in ~/.config/bennie-studio/sales-sprint-<owner-id>.json, private mode, atomic replacement, existing private worker.env reused. Back up that journal locally; never commit it. Local owner authentication and loopback restrictions retained. Existing shared CRM reads and explicit task updates continue using Supabase.
- Install from an isolated local source branch: stop the existing local launcher, keep existing config and old app folder, extract source into a new folder and launch Start Bennie Outreach.command. Requires Node and existing private worker.env. Verify local build, login, task list and save one journal entry before relying on the app. No hosted merge or deployment necessary.
