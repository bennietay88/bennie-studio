# Local Project Discovery

Project Discovery is part of the local Bennie Command Centre. It is not a public Bennie Studio feature and has no Vercel route or hosted scheduler.

## Where records live

- Each signed-in owner has a separate file under `~/.config/bennie-studio/project-discovery/<owner-uuid>.json`.
- The directory is restricted to the local owner (0700); record files are restricted to the owner (0600) and written atomically.
- Discovery records, schedules, source status and proposal drafts are not inserted into Supabase. Existing owner authentication and the existing service-catalogue read are reused.
- The local worker refuses to start under Vercel, CI or a non-local configuration profile. Only the loopback worker imports the feed and scheduler modules.
- Existing PR #178 browser-local records and refresh intervals are migrated to the file store on first load; the browser copy is removed only after a successful local save.
- Export CSV before moving or reinstalling the Mac. The dashboard currently retains up to 500 opportunities per owner.

## Discovery sources

Automatic public sources:

| Source | Access method | Notes |
|---|---|---|
| WordPress Jobs | Public RSS feed | Parsed as RSS; no homepage scraping. |
| Jobicy | Free public Jobs API and public batch-status endpoint | No bearer key or paid direct-application endpoint is used. Results are cached for one hour. The public feed may be delayed by about three hours and covers a rolling seven-day window. |

Manual-import sources:

- PeoplePerHour and Contra
- Reddit, LinkedIn and Facebook
- Public procurement / RFP portals
- Agency recruitment pages
- Search-result snippets and job-alert emails

These sources are not scraped or accessed through private accounts. Use the original public listing URL, paste a permitted alert/search result, or download a public RSS/Atom XML feed and import the file. User-supplied URLs are stored as source links; the worker does not fetch arbitrary URLs.

Country targets default to UK, Singapore, Malaysia, Australia, USA and Canada. Known out-of-target records are excluded from prioritisation. Unknown locations remain visible for manual review.

## Freshness, availability and scoring

- Discovery prefers the last 24 hours. It falls back to seven days only when no 24-hour results are returned.
- Jobicy listing availability is checked in batches no more than hourly. `Active`, `Closed` and `Unknown` are kept distinct. Unknown or unverified Jobicy records are not treated as eligible priorities until the owner opens the original listing and manually confirms its status. Manual confirmation is preserved over later automatic refreshes.
- All sources start unverified unless the source provides a verified active status. Open the original listing and manually mark it Active before it can become a Priority Opportunity. Manual status confirmation is preserved during later feed refreshes. Deadline dates and explicit closed/filled text are also checked; old records are marked stale for human verification.
- Application access begins as Unknown. Paid application access is excluded from priority. The owner must manually confirm capability fit and free application access before a record can become a Priority Opportunity.
- Maximum score is 100:

| Category | Weight |
|---|---:|
| Explicit buying intent | 25 |
| Capability match | 20 |
| Budget and profitability fit | 15 |
| Freshness | 15 |
| Competition | 10 |
| Portfolio relevance | 10 |
| Free application | 5 |

Budget/profitability is a screening estimate against Bennie Studio's current USD starting-price guide. It is not a net-margin calculation. Non-USD budget comparisons are left for human review; no exchange rate is guessed. No budget, contact, buyer, deadline or project is invented.

## Dashboard workflow

The local dashboard includes Today's Projects, Priority Opportunities, Proposal Centre, Applied, Follow-ups, Won and Lost, Archived, and revenue analytics by source. Records can be searched, sorted, filtered, imported/exported as CSV, and updated with stage, fit, application access, eligibility, budget, competition, follow-up date and collected revenue.

Proposal text is a draft only. Portfolio links are shown only where a matching showcase is known. The owner must open the original listing, verify terms and edit/approve every proposal. **The module never submits applications or sends messages.**

## Local scheduling

Choose Off, 1, 3, 6 or 12 hours. The schedule is stored locally and runs inside the local worker while it is running, even if the dashboard tab is closed. Quitting the local worker pauses discovery. Discover Now is a separate manual action. Public feeds are cached for one hour to respect the Jobicy API's polling guidance.
