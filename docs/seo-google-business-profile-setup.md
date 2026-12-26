# Google Business Profile integration setup

This integration uses the Google Business Profile APIs with the business.manage OAuth scope. Customers must authorize their own Google account and must have access to the specific Business Profile account and location.

## Google Cloud prerequisites

1. Use the same Google OAuth web client as Search Console, or configure a dedicated client by aligning the server OAuth configuration.
2. Request Google Business Profile API access for the Google Cloud project. Google requires an active, verified profile for 60+ days and a website representing that business. Approval is granted at the Cloud project level.
3. Enable the Business Profile Account Management, Business Information, and Reviews APIs.
4. Add this exact authorized redirect URI to the OAuth client:
   https://app.bennietay.com/api/seo/integrations/google-business-profile/callback
5. Ensure the OAuth consent screen includes the Business Profile scope:
   https://www.googleapis.com/auth/business.manage

Google Business Profile API access is not public or automatic. A connected Google account still only exposes profiles that account is authorized to manage. Google may return quota or permission errors until the Cloud project has been approved.

## Vercel environment

The integration reuses:
- GOOGLE_SEARCH_CONSOLE_CLIENT_ID
- GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET
- SEO_OAUTH_STATE_SECRET
- SEO_TOKEN_ENCRYPTION_KEY

Set:
- GOOGLE_BUSINESS_PROFILE_REDIRECT_URI=https://app.bennietay.com/api/seo/integrations/google-business-profile/callback

The OAuth client must have both the Search Console and Business Profile callback URLs registered if both integrations use it.

## Data handling

- Refresh tokens are encrypted in the service-role-only credential table.
- Location selection stores only the selected account and location resource identifiers.
- Review text and review-level content are fetched live and are not persisted by Bennie Studio.
- Review replies and listing edits are not automated. Any future write action must require specific customer approval.
