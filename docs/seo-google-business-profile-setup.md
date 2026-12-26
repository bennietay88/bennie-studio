# Google Business Profile online-only integration

Bennie Studio uses the Google Business Profile APIs only after a customer manually signs in with Google and explicitly initiates a read request. The browser receives a short-lived OAuth access token through Google Identity Services and calls Google's APIs directly. Access tokens stay in browser memory only.

This design intentionally does not:
- Request offline access or refresh tokens.
- Store Google OAuth tokens on the server.
- Proxy Business Profile API requests through Bennie Studio server endpoints.
- Run background or scheduled Business Profile requests.
- Automatically reply to reviews or edit Business Profile listings.
- Persist or aggregate review content.

## Google Cloud setup (Bennie Studio project)

The Business Profile API project belongs to Bennie Studio as the software provider. Google requires manual end-user sign-in and prohibits indirect third-party programmatic access through a provider's API project. The app therefore uses an online-only browser token and direct browser-to-Google API calls.

1. Request Business Profile API access for the Bennie Studio Google Cloud project. Google requires the applicant to manage a verified and active Business Profile for 60+ days and have a website representing the business. The qualifying profile can be the applicant's own office or a client profile they manage.
2. Enable the Business Profile Account Management, Business Information and Reviews APIs after approval.
3. Create an OAuth 2.0 Web application client in that project.
4. Add the authorized JavaScript origin: https://app.bennietay.com
5. Configure the OAuth consent screen for the business.manage scope:
   https://www.googleapis.com/auth/business.manage
6. Set this public client ID in Vercel for Production and Preview as needed:
   VITE_GOOGLE_BUSINESS_PROFILE_CLIENT_ID

No OAuth client secret or refresh token is used by this online-only browser flow. Do not add a client secret to Vercel for this integration.

## Customer workflow

1. A customer opens the SEO integrations dashboard.
2. They manually select Sign in with Google and grant Business Profile access.
3. They manually load authorized locations and select one.
4. They manually request the current review summary and recent reviews.
5. When the token expires or the page is reloaded, they sign in again.

The Google account must have permission to manage the selected Business Profile. API approval for the Bennie Studio project does not grant access to profiles the signed-in user cannot manage.

## Data handling

- Access tokens are held in React memory only and discarded on sign-out, page reload or expiry.
- Review data is fetched live and displayed without persistence.
- Selected locations are kept in the current browser session only.
- The cleanup endpoint removes legacy encrypted credentials created by the earlier server-side implementation.
- No review replies, Q&A responses, listing edits or background tasks are performed.
