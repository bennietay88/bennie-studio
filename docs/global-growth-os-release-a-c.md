# Global Growth OS — Releases A–C

This implementation extends the existing Business OS, CRM, revenue reporting and approval-first automation. It does not create a second CRM or replace existing execution workers.

## Markets

Malaysia (MY), Singapore (SG) and the United Kingdom (GB) are first-class market profiles. Each profile defines currency, timezone, locale, language defaults, phone prefix, consent reminders, search channels and messaging defaults. Currency is stored per business; amounts are not silently converted or summed across currencies. Historical financial records are never rewritten when a business market changes.

The market profiles are operational configuration aids, not legal advice. Before enabling outreach or analytics, the business owner must validate applicable privacy, marketing, cookie, data-retention, tax and platform requirements for the business and recipient location.

## Release A — P0 foundation

- Durable domain-event queue with idempotency keys.
- Business-scoped automation rules, run history and event history.
- Rules are disabled by default. External actions require owner approval.
- Event processor converts matching events into reviewable proposals; it does not send, publish, change pricing or spend.
- Revenue Leak Detector reads recorded 30-day visits, leads, orders, overdue execution items and unattributed conversions.
- Attribution touchpoints and conversion events preserve evidence and consent state.
- The Growth Intelligence page can queue internal actions for review in the existing Execution centre.

## Release B — P1 connected customer journey

- Adds consent-aware messaging contacts, conversations, templates and message records.
- Adds WhatsApp Cloud API webhook verification using the raw request body and `X-Hub-Signature-256`.
- Inbound WhatsApp messages are deduplicated and shown in a Business OS inbox with unknown consent by default. An inbound message is not automatically treated as marketing opt-in. The inbox supports evidence-backed opt-in records, opt-out and reply drafts.
- Outbound messages are blocked by the database guard unless recipient consent is recorded and the exact message has approval.
- Adds local-search profile and review data structures for Google Business Profile. Business OS also provides a live, online-only read-only Google Profile reader using the existing browser OAuth flow; tokens stay in browser memory.
- Adds integration status records without placing provider secrets in ordinary Business OS tables.

### External setup still required before live channel operation

- Configure `META_APP_SECRET` and `WHATSAPP_META_VERIFY_TOKEN` as server-side secrets; configure the Meta App webhook callback at `/api/businessos/webhooks/whatsapp`.
- Complete Meta Business verification/app review and connect each WhatsApp Business phone-number ID to its business integration. This release handles signed inbound webhook ingestion; outbound Cloud API delivery and per-business token-vault/OAuth setup remain gated.
- Complete Google OAuth client configuration, Business Profile API access/approval and account/location selection. The current release supports manual read-only account/location/review retrieval; background sync, persistent reporting, profile editing and review replies remain gated.

## Release C — P2 market and competitor intelligence

- Competitor watchlists are market-specific (MY, SG, GB).
- On-demand competitor scans are restricted to HTTPS public hostnames, pin validated public DNS addresses, reject redirects, enforce an 8-second timeout and a 512 KiB response limit, and store short evidence summaries/hashes rather than full page copies.
- First scan establishes a baseline; later content changes create source-linked observations and event records.
- Owner-entered competitor observations remain supported. Evidence must be reviewed before it becomes a campaign.

## Verification and rollout gates

- Run the full CI suite and SQL contract checks on the release PR.
- Apply the migration in a non-production/staging database first, then run Supabase Security and Performance Advisors.
- Test market changes without financial conversion; test tenant/owner access; test event idempotency and approval gates.
- Verify WhatsApp webhook signature failure, duplicate inbound delivery, inbound message capture, opt-out handling and blocked outbound attempts.
- Verify Google Business Profile OAuth/location scope before enabling any sync or review reply.
- Verify competitor scanner blocks localhost/private/link-local IPs, HTTP URLs, redirects and oversized responses.
- Do not merge or deploy to production until these checks pass and provider secrets/approvals are configured.
