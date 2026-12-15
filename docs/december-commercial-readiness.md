# December commercial release checklist
This release is for the $2,000 December 2026 and $5,000 January 2027 net income targets. Use MYT month boundaries; estimates never replace the ledger.

## Before accepting a production release
- Verify pricing with the live public pricing endpoint and the existing authoritative Stripe catalogue. Do not override promotions, waivers, or customer contracts with historical fallback prices.
- Run typecheck, build, selected regression suite, existing commercial lifecycle and outreach release gates once on the final commit. Keep all security and tenancy gates enabled.
- In isolated staging with test-mode Stripe and fixture tenants: public preview (quick and saved), real persisted fixture lead, quote, checkout success/cancel, webhook idempotency, onboarding, approval, launch, cancellation and refund. Confirm no production mail or payment is sent.
- Inspect owner, platform staff, business admin and client navigation at mobile and desktop widths; check unauthorized routes and cross-tenant reads.
- Verify reply classification, delivery/bounce/complaint/suppression and manual-only follow-up using fixtures; never mark real customer tasks complete without evidence.

## Operational release items
- Owner: import business-only bank CSV and actual expenses; reconcile neutral bank entries against payment provider records, resolve FX and review flags. Do not treat accepted proposals or duplicate payouts as income.
- Work urgent sales tasks first, including reply reconciliation and new lead responses. Do not automatically resend or clear low-priority records.
- Offer existing scoped starter and bespoke projects alongside recurring managed plans; confirm written quotations before charging.
- Publish case studies only with approved genuine customer work and documented results. Independent design studies remain labelled concepts.

The code changes do not fabricate income, customers or test outcomes. No new production payment, email, catalogue mutation, or direct data write is required by this release.
