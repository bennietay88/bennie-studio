# Google Search Console integration setup

This integration uses the Google Search Console API with read-only access. Customers must authorize their own Google account and must have access to the matching Search Console property.

## 1. Configure Google Cloud

1. Create or select a Google Cloud project.
2. Enable **Google Search Console API**.
3. Configure the OAuth consent screen and publish the app when ready for production use. If the app remains in Testing mode, Google may expire refresh tokens after a limited period.
4. Create an OAuth client with application type **Web application**.
5. Add this exact authorized redirect URI:

   `https://app.bennietay.com/api/seo/integrations/google-search-console/callback`

6. Add `https://app.bennietay.com` as an authorized JavaScript origin.
7. Make sure the customer Google account is an owner or full user of the Search Console property that matches the SEO project domain.

## 2. Configure Vercel environment variables

Set these for the production environment in the Bennie Studio Vercel project:

| Variable | Value |
|---|---|
| `APP_PUBLIC_URL` | `https://app.bennietay.com` |
| `GOOGLE_SEARCH_CONSOLE_CLIENT_ID` | OAuth client ID from Google Cloud |
| `GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET` | OAuth client secret from Google Cloud |
| `GOOGLE_SEARCH_CONSOLE_REDIRECT_URI` | `https://app.bennietay.com/api/seo/integrations/google-search-console/callback` |
| `SEO_OAUTH_STATE_SECRET` | A unique random secret, at least 32 bytes |
| `SEO_TOKEN_ENCRYPTION_KEY` | A separate unique random secret, at least 32 bytes |

Generate the two application secrets independently, for example with:

```bash
openssl rand -base64 48
openssl rand -base64 48
```

Do not reuse the Google client secret as either application secret. Do not commit these values to Git or paste them into source files.

## 3. Apply the database migration

Apply:

`supabase/migrations/202612260001_seo_google_search_console.sql`

The migration creates:
- Service-role-only encrypted credential storage.
- Short-lived, single-use OAuth state records.
- Service-role-only Search Console daily query/page performance rows.

The customer-facing `seo_integrations` row contains only safe connection metadata and aggregate metrics; it does not contain the refresh token.

## 4. Connect and sync

1. Deploy the migration and Vercel environment variables.
2. Open **Dashboard → SEO Growth → Integrations**.
3. Select **Connect Google Search Console**.
4. Authorize the Google account and grant read-only Search Console access.
5. Bennie Studio matches the Google property against the SEO project domain.
6. Select **Sync Search Console** to import the finalized reporting window. Google data is delayed, so the sync intentionally ends three days before the current date.

## Important limitations

- The connection does not grant access to Google Analytics or Google Business Profile.
- Search Console does not report Google Maps pack rankings.
- Google Business Profile APIs require separate Google Cloud API enablement and approval; that integration is not represented as connected here.
- Search Console query data can be anonymized or omitted by Google. Empty query rows do not mean the website has no traffic.
- Search Console average position is an aggregate metric, not a guaranteed local ranking.
