# WordPress staging acceptance test

Run this against a **clean, dedicated HTTPS staging WordPress installation** only. Do not use a production or populated customer site.

## Before running

1. Complete the approved Bennie Studio delivery flow on staging first. The script validates the installed result; it does not provision or activate anything.
2. Install the current SiteFoundry/Bennie WordPress connector and complete deployment through the authenticated Bennie Studio workspace.
3. Create a temporary WordPress Application Password for a staging administrator. Do not paste it into chat, commit it, or put it in a shared shell history.
4. Use Node.js 26.x.

## Run

From the Bennie Studio repository root:

```bash
export WP_STAGING_URL="https://esspace.bennietay.com"
export WP_STAGING_USER="your-staging-admin"
read -s WP_STAGING_APP_PASSWORD
export WP_STAGING_APP_PASSWORD
export WP_BUILDER_MODE="gutenberg"
# Optional: assert the exact project ownership marker
# export WP_EXPECTED_PROJECT_ID="your-project-id"
# Optional: check a published page containing the Growth Core shortcode
# export WP_GROWTH_FORM_PATH="/contact/"
export WP_TEST_REPORT="./wordpress-staging-acceptance-report.json"
node scripts/wordpress-staging-acceptance.mjs
unset WP_STAGING_APP_PASSWORD
```

For the optional Elementor path, set `WP_BUILDER_MODE=elementor_pro` only after Elementor Core and Elementor Pro have both been installed and activated on the staging site.

## What it checks

- Authenticated connector health and minimum connector version 1.4.
- Active generated theme and optional project ownership marker.
- Builder status; Elementor Core + Pro activation when explicitly selected.
- Seeded Home and Contact pages.
- Native Gutenberg blocks and front-page template parts in Gutenberg mode.
- Optional Growth Core enquiry form markup and anti-replay token field on the supplied page.

## Safety and limits

This is intentionally a **read-only acceptance preflight**. It uses GET requests only. It does not deploy, switch themes, alter pages, submit enquiries, create leads, send email, test outbound notifications, or make payments. The full customer journey still requires a controlled staging enquiry test using a dedicated test mailbox, followed by manual verification of the lead inbox and notification. Revoke the temporary Application Password after testing.

Exit code is 0 only when all selected checks pass; otherwise it is 1. The JSON report contains check names and outcomes, not credentials. The default staging target is `https://esspace.bennietay.com`; override it with `WP_STAGING_URL` only when testing a different dedicated staging site.
