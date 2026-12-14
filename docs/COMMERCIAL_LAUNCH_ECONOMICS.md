# Commercial launch and project economics

## Changes
- Correct the current catalogue validation for the existing Brand Website, Growth Website and Online Store, including individually adjusted quotations. Existing signed agreements retain historical pricing.
- The owner can record private cumulative cost revisions on the existing custom proposal card. Planned minutes, actual minutes to date, loaded hourly labour cost and direct expenses are explicitly nullable (unknown is not zero). Each revision requires evidence and optimistic concurrency; the service role may insert/read only. No customer-facing proposal or payment state is modified. No finance transaction is created.
- The planned contribution is quote minus planned labour and direct expense, and the percentage divides by the quote. Quote less recorded costs is not realized profit or cash. Overhead, processor fees, tax and incomplete expense records remain outside these figures. Record actual acquisition costs in the existing Outreach Completion workbench; do not double-count them as project direct expenses unless allocated explicitly. CAC requires verified paid customers and attributed spend.
- Five optional custom-project drafts are available inside the existing template editor. Loading a draft does not save it, modify cadence or send mail. Review before saving; future eligible drafts can use saved copy. Existing overrides and policy are preserved.

## Release acceptance
Apply the exact rollout SQL only after the disposable SQL security tests pass, then verify the production service-only read/insert privileges and customer denial. No real cost records or test customer data should be inserted in production. Test owner controls after authentication.
The real Stripe sandbox and isolated Supabase project remain prerequisites for native payments; a live-only Stripe connection does not authorize live test charges. Automated WordPress deployment still requires a verified dedicated destination and provider acceptance. Prior WP24/SiteSprint database retirement verified; do not restore those services. No changes to unrelated projects.

## Commercial target
Two Brand projects, two Growth projects and one Online Store at their published starting prices = RM27,000 contracted gross quotation target, not actual revenue. Prioritize personal responses to the existing five new leads and reconcile the reply queue before expanding outbound activity. Do not fabricate contact eligibility, positive reply classification, cost or payment evidence.
