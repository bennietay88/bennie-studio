# Local Operations Center — staged release

## Release sequence
1. CI must pass for the exact release commit. Apply the reviewed routing migration **before** deploying the hosted code that reads execution_policy. The migration defaults to online_only and leaves routing disabled.
2. Deploy and verify hosted customer review submission, inbound webhooks and payment services. Confirm no internal job has been unexpectedly moved.
3. Package the same reviewed release source. Install Node 26 if absent; unzip, double-click Start Bennie Outreach.command (macOS), and use the existing private worker.env. Credentials are never embedded.
4. Open Operations Center, inspect queue and select Enable local audit routing. Only queued internal prospect audits are moved. The local worker preference persists across restarts. Closing the app pauses actual execution, not database routing. Return queued work online explicitly if necessary.
5. Verify one local audit result and its public share link before processing a batch. Review failed/stale attempts individually; never automatically reset uncertain jobs.

## Scope and limitations
- Local-only prospect audit/crawl, source evidence collection, existing deterministic campaign concept generator, and CSV intake; uses DNS-pinned fetcher. No browser screenshot engine or external lead-discovery crawler is included.
- Existing local email automation and reply management retain recipient and provider safeguards. No historical outreach is automatically released. Public inbound webhooks remain hosted.
- Customer-requested audits and tenant SEO jobs stay online; local preferential routing with fallback is not yet implemented. Local technical website analysis includes robots, sitemap and bounded links.
- Local reports, CSV and Markdown proposal/content briefs are preparation tools, not automated AI publishing, full finance analytics, PDF generation or database backup.
- Resource-aware polling, 1–2 concurrent jobs, persistent preference, manual return-online control. No OS login service or automatic expired-lease reset.
- Source package requires Node and private setup once; not a signed binary or self-updating installer.
