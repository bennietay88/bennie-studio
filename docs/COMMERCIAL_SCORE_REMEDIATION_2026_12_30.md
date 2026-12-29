# Custom-site offer and commercial audit remediation — 30 December 2026

## Audit baseline supplied for this review

| Area | Starting score | Target |
| --- | ---: | ---: |
| Repeatable acquisition | 12 | 80 |
| January readiness | 15 | 80 |
| Competitive advantage | 22 | 75 |
| Time allocation | 24 | 85 |
| Urgency | 25 | 80 |
| Pricing sustainability | 27 | 85 |
| Positioning focus | 32 | 85 |
| Reason to choose you | 38 | 80 |
| Sales simplicity | 41 | 85 |
| Portfolio evidence | 42 | 85 |
| Buyer specificity | 44 | 85 |
| Package clarity | 46 | 90 |
| Trust | 55 | 85 |
| Five-second value | 65 | 90 |
| Visual credibility | 70 | 85 |
| Offer definition | 72 | 90 |

The score rubric, assessment evidence and scoring window were not included. These values are preserved as the baseline; this release does not manufacture higher scores. Re-run the same audit rubric after the changes are live and operating evidence is available.

## Implemented customer-facing changes

- Restored the original Custom Websites page structure and original core buying paths rather than exposing every possible service on the public page.
- The public page uses USD guide references by default and has no currency selector. Brand Website and Growth Website display the relevant USD guide ranges; online-store work is quoted after discovery.
- Existing WordPress starter project cards remain, but request a USD quotation rather than displaying the Malaysia-only package amounts.
- Extra quick jobs, CMS/CRM implementation, custom business applications and ongoing support are kept in a separate sales rate card. Share it with prospects when they ask for a specific service; it is not a public page or navigation item.
- Quick jobs are scoped improvements to an existing site, not full rebuilds. Recurring support is separately scoped and is not presented as a managed website subscription.
- Public enquiry CTAs default to the international/USD market. The existing enquiry form remains the intake path; it does not create a new CRM, schema, checkout or payment flow.
- Malaysia-specific package prices and payment calculations remain MYR-based in the existing backend. No migration, payment logic or saved agreement was changed.
- The page retains honest scope, exclusions, approval and handover language. No fake countdowns, false scarcity, guaranteed leads, guaranteed rankings or guaranteed sales.

## Evidence required before increasing the audit scores

| Area | Fix introduced | Evidence still required before a defensible higher score |
| --- | --- | --- |
| Repeatable acquisition | Service-specific enquiry choices and consistent CTA tracking | Attributed eligible prospect cohort, qualified enquiries, positive replies, proposals and paid conversion |
| January readiness | Clear service scope and enquiry routing | Actual delivery slots, tested notifications, proposal turnaround and fulfilment checklist for each service |
| Competitive advantage | Human review, WordPress editability, tested enquiry paths and handover explained | Verified shipped projects, permitted customer reviews and documented customer outcomes |
| Time allocation | Work separated into quick jobs, project builds and recurring support | Actual time by job type and stage, including sales/admin time and rework |
| Urgency | No false urgency added; realistic start date will be confirmed per quote | Capacity-backed start windows and recorded response times |
| Pricing sustainability | Separate guide-price ladders and explicit scope boundaries | Actual labour, direct hosting/licence costs, revisions, support load and contribution per service |
| Positioning focus | One focused public Custom WordPress offer page; additional services are presented only when relevant | Visitor and enquiry evidence showing the intended buyers understand the offer |
| Reason to choose you | Delivery method and QA differentiators are explicit | Verified examples and buyer feedback comparing the value delivered |
| Sales simplicity | Original public offer page, one USD default and a private rate card for extras | Form completion rate, quote turnaround and objections observed in real sales calls |
| Portfolio evidence | Concepts and real commissioned work remain distinct | Approved client projects, permission, defined role/scope and verifiable results |
| Buyer specificity | Public project choices stay focused; the private rate card separates quick fixes, larger builds and ongoing support | Lead qualification showing which segments convert profitably |
| Package clarity | Public core offers are concise; the private rate card supplies ranges and scope boundaries for additional work | Real quote variance and delivery data confirming the boundaries work |
| Trust | Pricing basis, approval, exclusions and handover are stated | Published policies, working notifications, independent reviews and verified delivery |
| Five-second value | Original Custom WordPress headline and project framing are retained | Usability test with target buyers; confirm comprehension without coaching |
| Visual credibility | Original page layout is retained rather than adding more public service-card density | Desktop/mobile visual QA, accessibility, performance and live form tests |
| Offer definition | Core public projects plus a separate share-on-request USD rate card | First completed projects proving each offer can be delivered as scoped |

## Pricing notes

- The custom-site page defaults to USD and does not offer a MYR/USD switch.
- Brand Website and Growth Website display USD guide ranges of $1,000–$1,500 and $1,500–$2,500 respectively. WooCommerce is quoted after discovery.
- The extra quick jobs, CMS/CRM, custom application and monthly support amounts are recorded in `docs/sales/custom-site-rate-card-usd.md`.
- The USD rate card is a sales aid, not a fixed-price checkout schedule. The final written quote confirms the scope, revisions, milestones and any hosting, licence, tax or third-party costs.
- The existing Malaysia-specific starter-package prices and payment calculations remain MYR-based internally. The public Custom Websites page does not display those MYR package prices; it requests a USD quotation instead.
- Existing project IDs (`brand`, `growth`, `online-store`) and starter package IDs (`landing`, `corporate`, `ecommerce`) remain intact for compatibility.

## Verification

- Added regression coverage for the original public page structure, USD-default enquiry routing and the private rate-card contents.
- Build, typecheck, regression tests and responsive browser checks are required before merging.
- No production migration, payment transaction or customer communication is part of this change.