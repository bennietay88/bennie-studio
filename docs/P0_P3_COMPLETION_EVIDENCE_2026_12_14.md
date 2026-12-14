# P0–P3 completion evidence — 14 December 2026

Production baseline before readiness release: cf2bec772ff33d77e0df13f4f220bceb6efe40be, Vercel READY. Previous release passed 1,109 application tests and disposable WordPress connector integration. Do not equate build readiness with live provider acceptance.

## P0: Commercial activation
- Production native state guard and customer satisfaction/deployment migration already applied.
- Payment sandbox mode must use a separately configured Supabase project ref matching the exact HTTPS Supabase URL, never the canonical production ref; a boolean flag alone is insufficient.
- Migration 20261214061629 generated one stable 32-byte recovery key inside the existing encrypted Vault. Verified readiness true, service-role RPC execute granted, anon/authenticated RPC execute denied; key material not retrieved. Existing environment key remains authoritative if configured.
- Production payment and remote deployment switches remain disabled until actual provider sandbox acceptance, webhook settlement/refund verification, and a dedicated authorized WordPress destination are established. Only the application's config readiness is displayed, not a claim of live activation.

## P1: Acquisition
- Preserve approved Brand Website RM3,800, Growth Website RM5,800, Online Store RM7,800 starting budgets. Custom-first homepage, intake, proposal preselection and offer counts; not a fixed checkout or automatic scope discount.
- Production aggregate audit: 1,494 active prospect records (1,293 Tier C, 201 unclassified), 5 new leads, 21 high-priority open actions, 1,324 low-priority follow-ups. Eleven inbound records classified unknown/manual review contain only mailbox placeholders, not substantive reply bodies. Do not infer human interest or legal contact permission from subject lines; reconcile against the authorized actual mailbox.
- Do not send automatic cold outreach or mark existing ambiguous replies as qualified. No manual real lead/contact activity was fabricated.

## P2: Fulfilment and support
- Actual disposable connector test verifies install, seed, project ownership, homepage, backup and rejection. Payment-to-delivery regression uses simulated provider receipts, not real sandbox payments.
- Support refresh handles status changes and preserves success of an already-submitted message even if reopening fails. Satisfaction form is available on resolved/closed owned support tickets; custom project feedback after verified live handover. All-time CSAT zero responses is not a score.
- A real authenticated tenant acceptance test and recurring maintenance/renewal remain required. No customer site modified and no actual customer charged.

## P3: Legacy cutover
The three connected Vercel teams no longer list the standalone SiteFoundry and Portfolio projects. This is observed inventory, not a claim that this release deleted them. Neither legacy hostname was attached to the canonical Studio project in the domain listing. Current DNS ownership and redirect health are not confirmed; do not blindly attach aliases or forward signed transactional routes.

Read-only legacy candidate Neon inventory:
| Candidate | Non-empty commercial records | Payment records |
|---|---|---:|
| wp24-production-db | 900 prospects; 1 complimentary USD order (zero total, no linked Stripe session); 1 project waiting for intake (zero paid, waiver recorded); 2 expired USD template orders with no linked payment intent; 2 Stripe event rows; 1 client; 2 users | 0 |
| wp24-preview-db | 1 user; 2 Stripe event rows | 0 |
| sitesprint-db | 20 prospects; 20 dispatched outreach records; 1 user | 0 |

Normalized domain/email hash comparison across 1,619 current Studio prospect rows (including archived/deleted) found no direct matches among the 920 candidate source prospect rows; 200 of 900 WP24 rows lacked both comparable keys. This comparison is a reconciliation signal, not proof of unique businesses or definitive source identity. No raw contact details, secrets, payment identities or credentials were exported. No migration of candidate contacts or retirement without source ownership/provenance verification; preserve outreach suppression, consent and financial history.

Shopify, international scoped services and legacy transactional/customer portal equivalents require explicit compatibility review. No live subscription or checkout route is forwarded to a non-equivalent canonical endpoint. Unrelated FlowBill, Resources and other projects untouched.

## Acceptance rule
A green deployment is required but not sufficient. Record actual isolated provider evidence and authenticated tenant journey, verify domain ownership and preserve/reconcile data before enabling or retiring external systems.
