# Bennie Growth Core

A standalone, customer-owned WordPress plugin for website enquiry capture and an administrator-managed enquiry inbox.

## Requirements

- WordPress 6.6 or newer
- PHP 7.4 or newer
- A working WordPress database
- A working site email transport for notifications (the plugin stores an enquiry even when email delivery is unavailable)

## Install

1. In WordPress, open **Plugins → Add New Plugin → Upload Plugin**.
2. Upload the file named bennie-growth-core.zip.
3. Activate **Bennie Growth Core**.
4. Open **Bennie Leads** in the WordPress admin sidebar.
5. Confirm the notification recipient, retention period and consent statement.
6. Add the shortcode [bennie_growth_form] to the desired contact page.

Optional shortcode settings:

- [bennie_growth_form form_id="contact" submit_label="Send enquiry"]
- [bennie_growth_form form_id="quote" submit_label="Request a quote" privacy_text="Your approved consent statement"]

## What it does

- Stores name, email, optional phone, message, the exact consent statement and acceptance timestamp, source page and a keyed/hash-only abuse identifier in a dedicated WordPress table.
- Notifies the configured site owner using wp_mail.
- Keeps the lead even if email transport reports failure; notification state is visible in the admin inbox.
- Provides administrator-only status updates and CSV export.
- Escapes exported spreadsheet values that could be interpreted as formulas.
- Supports WordPress personal-data export and erasure.
- Purges leads automatically after the configured retention period (30–730 days).
- Uses same-origin checks, short-lived server tokens with atomic one-use claims, honeypot detection and transient rate limits. Logged-in front-end sessions also use WordPress REST nonces; anonymous public forms do not depend on cached time-limited nonces.
- Does not phone home or require a Bennie account, subscription, API key or remote activation service.

## Data and privacy

The plugin stores enquiry personal data on the customer's WordPress database. The site owner is responsible for the privacy notice, lawful basis/consent wording, retention selection, access control, backups, email transport and responding to data requests. The plugin stores a keyed hash of the connecting IP for abuse mitigation, not the raw IP. The hash is not an anonymisation guarantee. WordPress administrators can view and export leads.

The default retention is 180 days. The site owner should choose a shorter appropriate period where possible. Deactivating the plugin does not delete leads. Data is preserved by default when the plugin is deleted. The administrator can explicitly enable deletion under **Bennie Leads → Uninstall data handling**; only then will uninstall remove the lead table and plugin settings.

## Notifications

Notifications use wp_mail and the WordPress hosting mail configuration. Delivery is not guaranteed by this plugin. Configure an authenticated mail transport and verify receipt before launch. A failed notification does not discard the stored enquiry; administrators can see the failure in the inbox.

## Security boundaries

This is a lightweight enquiry inbox, not a full CRM, booking engine, payment processor, marketing automation service or spam-proof CAPTCHA. It does not claim to stop all automated abuse. Use WordPress updates, TLS, backups, least-privilege administrator accounts and a reputable mail transport. Consider additional managed WAF / anti-spam protection for high-volume forms.

The plugin is independent of the SiteFoundry/Bennie deployment connector. It has no deployment, theme-switching, user-management or remote-control endpoints.
