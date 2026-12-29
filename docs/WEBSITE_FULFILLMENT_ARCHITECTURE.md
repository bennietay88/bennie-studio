# Bennie Studio Website Fulfillment Architecture

Status: agreed scope for implementation
Scope owner: Bennie Studio
Delivery targets: Managed Bennie Studio and customer-owned WordPress only
Deferred: Astro and all other new output platforms

## Product decision

Bennie Studio will own one design and fulfillment intelligence system. The existing managed website renderer and the customer-owned WordPress output are delivery adapters. They must not create separate design engines, quality definitions, or business decision systems.

Do not replace the existing Design Studio, design packs, Creative Director, composition engine, section library, managed renderer, or custom website production workflow.

## Canonical Website Blueprint

`WebsiteBlueprint` is a versioned, platform-neutral snapshot created from either:
- an existing managed `Website` model; or
- a verified custom-production brief and approved `ProductionPlan`.

The blueprint records:
- delivery target and source;
- project identity and immutable revision;
- business identity, audience, goal and verified facts;
- approved brand and design tokens;
- pages, SEO metadata, sections, composition variants and customer content;
- capability states, distinguishing configured functionality from placeholders, links or work still requiring setup.

The blueprint is not a new page editor or renderer. Existing models remain the editing source for the first release. It is the shared hand-off contract, validation boundary and QA snapshot.

Schema changes must be versioned. Unknown fields must fail validation rather than execute.

## Shared decision and quality engine

All outputs must reuse the applicable existing decisions:
- business brief and verified-fact discipline;
- approved Design Director schema, profiles, packs and variants;
- concept distinctness and structural-similarity review;
- identity preservation for redesigns;
- anti-placeholder, anti-fabrication and anti-AI-cliché checks;
- existing `assessWebsiteDesign` checks and production-readiness thresholds;
- existing launch-readiness policy, CTA audit, SEO and contact-path requirements;
- internal creative + responsive review (represented by the current managed system's single authorised internal approval), and exact-revision customer approval.

The platform adapter adds additional requirements; it must not weaken shared checks.

### Gate sequence

1. Brief and evidence integrity.
2. Design direction and approved composition.
3. Content, asset and source-identity integrity.
4. Shared structural/design QA.
5. Output compilation and artifact integrity.
6. Platform-specific functional, responsive, accessibility, SEO, performance and security QA.
7. Human visual and technical review.
8. Customer approval tied to immutable revision and artifact digest.
9. Payment/scope, deployment, live-domain/SSL, post-publish verification and handover.

A blocked gate cannot be converted to passed by AI. Any authorised exception must be explicit, attributable and accompanied by a reason. Automated scores are diagnostics, not proof of aesthetic quality, conversion performance or future defect-free operation.


### Decision history persistence

- WordPress decision snapshots are stored inside the existing append-only custom build QA record, together with that revision's artifact digest. The WordPress snapshot records structural uniqueness review (including the existing near-match rationale gate) and archive SHA-256 integrity.
- Managed release decisions are derived from the current website revision and the existing persisted internal/customer approval revision fields. This first increment does not create a second managed approval table or duplicate the existing release authority. Historical managed decision-event journaling is a separate enhancement if required.

## Delivery target A: Bennie Studio Managed

- Continue to use the current managed website model, renderer, domains, release flow and customer dashboard.
- Use the shared blueprint adapter for the same revision and the current business identity.
- Reuse existing launch-readiness, critical CTA, SEO, responsive, internal approval, customer approval, domain and SSL gates.
- Keep the hosted app as the control plane for customer/project status, approvals, managed operations and reporting.
- Local execution may assist building and QA, but the hosted application and customer-facing managed service must continue to operate when the local worker is offline.

## Delivery target B: Customer-owned WordPress

The delivered customer website must run independently on the customer's hosting.

- `Bennie Growth Theme`: approved theme templates, template parts, patterns, design tokens and presentation.
- `Bennie Growth Core`: essential site-independent business functionality such as lead capture, form handling, consent-aware tracking hooks and required settings. This is a separately installable plugin, not a dependency hidden in the theme.
- Optional `Bennie Growth Connect`: a separately enabled, revocable connection to hosted Bennie services. It is never required for the website to function.
- WooCommerce remains an optional WordPress-specific extension with its own scope, configuration and end-to-end acceptance tests.

The native WordPress provisioning connector remains a deployment/control connector. Bennie Growth Core is a separate installable plugin with a WordPress shortcode, same-origin form endpoint, one-time form tokens, honeypot and rate-limit controls, a dedicated lead table, administrator inbox, email notification status, CSV export, privacy exporter/eraser and configurable data retention. The production build creates a standalone ZIP at /downloads/bennie-growth-core.zip. The custom production workspace can select either email-link contact or the Growth Core shortcode; the capability remains not_configured until the plugin is installed on the destination and a real test enquiry plus email notification are verified.

### WordPress independence and customer rights

- Customer must receive the complete delivered theme and core-plugin source, assets, configuration and handover documentation.
- No mandatory activation server, phone-home requirement, forced subscription check, remote-disable feature or Bennie-hosted dependency may be placed in the core website.
- Customer must be able to continue operating, editing, backing up, migrating and hosting the delivered website without a Bennie account.
- Optional hosted connection can be disconnected without breaking core functionality.
- Third-party software and fonts remain subject to their own licences. Customer agreements must distinguish transferable bespoke work from the reusable generic framework and third-party materials.
- Never package hosting credentials, WordPress application passwords, API secrets or payment credentials into an artifact or handover archive.

### Capability truthfulness

The blueprint must distinguish:
- `configured`: installed, configured and tested on the destination;
- `email_link_only`: email/telephone link, not a working form or lead database;
- `not_configured`: not implemented or not configured;
- `not_assessed`: not yet verified.

Do not describe a contact link as lead capture, a form as CRM, an analytics placeholder as tracking, or a WooCommerce theme as a fully configured store. Every capability included in agreed scope needs an actual destination-site test and evidence.

### Current Growth Theme implementation increment

- Generated WordPress output is a native block theme, recognised by its `templates/index.html` structure, with separate editable header/footer template parts under `parts/`.
- Seeded page sections use native Gutenberg group, heading, paragraph, image, columns, buttons and shortcode blocks; customers can edit page content in the Block Editor rather than receiving a single opaque HTML page body.
- `theme.json` exposes the approved brand/accent palette, typography and spacing presets; editor styles carry the same design tokens into editing. The theme includes reusable, namespaced Hero, Services and FAQ patterns registered under the Bennie Growth category.
- The header uses a WordPress Navigation block with explicit editable Navigation Link blocks for the approved pages; the footer and top-level templates can be edited in Appearance → Editor. The package is independent of Bennie-hosted services; Growth Core remains a separate plugin.
- Gutenberg is the default builder. An optional Elementor Pro builder mode exports editable Elementor page data plus Elementor-compatible theme locations and re-importable header/footer template JSON. The theme package never includes Elementor Core or Pro plugin files, licence keys or account credentials.
- Elementor Pro is an optional customer/agency-licensed dependency. Elementor Core must also be installed and active. The delivery connector verifies both plugins are active before seeding Elementor pages. Header/footer Theme Builder JSON still needs to be imported and assigned to the agreed display conditions (normally Entire Site), then visually tested; a PHP fallback remains until that step is complete.
- The disposable WordPress integration verifies the Gutenberg block content, Site Editor template API, rendered responsive pages and navigation. Elementor archive structure and builder JSON are unit-tested; a real Elementor Pro customer/agency-licensed site still needs installation-specific rendering, Theme Builder and responsive acceptance before those capabilities are marked configured.

### Current Growth Core implementation increment

- The plugin is installed independently through WordPress Plugins; it is not bundled inside the theme and does not call Bennie servers.
- Lead records remain in the customer's WordPress database. Retention defaults to 180 days and is configurable from 30 to 730 days. Deactivation preserves records; uninstall preserves records unless the site owner explicitly enables the deletion option in the Bennie Leads settings.
- The exact consent statement displayed and accepted is retained with an acceptance timestamp. It is included in administrator review, CSV export and WordPress personal-data export. Historical records from an earlier plugin schema can remain without consent evidence while the table is upgraded.
- Email notifications use the destination WordPress mail transport. A failed email does not discard the lead; the administrator inbox records the notification outcome.
- Public form submissions use same-origin checks, short-lived tokens with atomic one-use claims, honeypot detection and transient rate limiting. Temporary token and replay records are cleared on uninstall. This is abuse mitigation, not a guarantee against all bots.
- The delivery workspace provides the standalone plugin download and handover instructions. Site owners must configure the recipient and consent language, install/activate the plugin, and verify a real enquiry and notification before the capability is marked configured.
- The disposable WordPress integration workflow installs the generated plugin ZIP and exercises the public form and administrator inbox. The full platform-specific release gate still requires the generated-theme + plugin combination, desktop/mobile QA, backup/recovery, customer acceptance and live-site verification.

## Local and hosted application responsibilities

Shared hosted records:
- customer, CRM, quotation, project scope and payment state;
- blueprint/revision references and artifact digests;
- gate decisions and evidence;
- review, approval and handover state;
- delivery/deployment state and support history.

Local fulfillment worker:
- local build/compile and package operations;
- local WordPress/Chromium test environments;
- screenshot generation and visual QA evidence;
- artifact assembly, hashing and controlled delivery tasks.

Hosted control plane:
- initiate, queue and observe work;
- expose the same project, blueprint, gate, revision and approval state;
- receive results and logs from local execution;
- continue serving customer/project operations when the local worker is offline.

Do not create separate local and hosted business databases or diverging gate definitions. Local-only tasks may wait in a visible queue; they must not silently appear complete.

## Releases

### Release A — Shared blueprint and gates
- Add strict versioned blueprint schema and managed/WordPress adapters.
- Connect managed release readiness to the existing shared launch policy.
- Attach blueprint summary, decision log, capability states and warnings to immutable WordPress build QA.
- Add regression tests for both targets.
- No new platform, external service or production migration unless a specific schema change is justified.

### Release B — WordPress framework completion
- Finish the block theme architecture and approved section adapters.
- Deliver the separately installable Bennie Growth Core plugin (first functional implementation added; acceptance testing and hardening remain).
- Ensure preview and exported WordPress output use the same approved composition rules.
- Ensure all generated controls work on the installed site, including real forms/lead submission and confirmation/notification paths.
- Keep the deployment connector separate from the product core.

### Release C — Fulfillment automation
- Blueprint-driven build workflow, local worker and hosted job control.
- Deterministic artifacts, SHA-256, immutable revisions, replay protection and decision evidence.
- Automated WordPress staging install, functional checks, screenshots and rollback verification.
- Fail closed on missing evidence and uncertain remote state.

### Release D — Commercial readiness
- Package-specific capability matrix for basic, custom, Growth System and WooCommerce.
- Customer-owned source delivery, licensing/handover documentation and customer training.
- Security, backup, update and support boundaries.
- Pilot with a small number of real projects before adding more templates or extensions.

## Acceptance criteria

- Existing managed customers, websites, routes, domains and current approvals remain compatible.
- Managed and WordPress outputs resolve the same applicable design decisions from the same engine.
- A failed high-severity shared gate blocks packaging/release.
- Build QA records include the exact blueprint schema version, project revision, capability states and gate decision snapshot.
- WordPress artifact hash must match the reviewed/approved archive at deployment and handover.
- Customer approval is bound to the exact immutable revision/digest; later edits require a new revision and approvals.
- A fresh WordPress install works without access to Bennie hosting or credentials.
- Core plugin and theme can be installed, modified, backed up and operated after optional Bennie Connect is removed.
- Functional tests cover the agreed forms, lead routing, tracking, booking/ecommerce integrations and checkout when those capabilities are in the scope.
- Actual WordPress/Chromium desktop and mobile screenshots are retained for human review.
- CI tests, type-check, production build, database assertions and deployment smoke tests must pass before merge/deploy.
- No production migration, deployment, live WordPress installation, firewall change, customer notification or payment action is executed without the relevant approval.

## Explicit non-goals

- Astro or another new site output platform.
- A new proprietary page builder.
- Hundreds of static page combinations.
- Replacing the managed renderer or current design lab.
- Automatic publishing without human/customer gates.
- Claiming guaranteed rankings, leads, sales, visual perfection or zero support incidents.
