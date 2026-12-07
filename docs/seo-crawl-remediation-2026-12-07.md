# December 7 pre-release verification and SEO remediation

## Source audit
December 6 crawl exported December 7: 199 indexable pages not in sitemap (18 app, 97 portfolio, 84 web); 11 URLs with more than three parameters (10 app, 1 portfolio; one duplicate row for book-demo).

## Bennie Studio source changes
- Replace outdated hard-coded cadence assertions with assertions verifying saved offsets and configurable scheduling; keep existing send approval checks.
- All 18 reported app URLs accounted for: 16 already listed; add `/portfolio/sample/dental`, `/personal-profile`. Verify canonical HTML and unique sitemap entries during CI.
- Explicitly route /generate-preview to its static HTML, preserving legitimate industry/service/campaign query parameters. Existing clean canonicals remain intact.
- Mark token-protected sales preview URLs as noindex, nofollow and exclude them from robots crawling and sitemap. Do not index previews or audit report shares.

## Remaining verification / separate sites
The sitemap warnings largely concern cross-subdomain discovery, not necessarily missing entries. Portfolio and SiteFoundry require their own sitemap coverage checks. The reported parameter-heavy links originate on public referring pages (including bennietay.com); remove redundant parameters at the referring source, preserving actual attribution and functional parameters. Do not strip report keys, preview tokens, affiliate references or checkout parameters. Re-crawl each hostname with its own sitemap, or configure all three sitemap URLs in the audit. Live sitemap reachability and post-release crawl results not yet verified. Do not claim all 199 resolved solely from source changes.
