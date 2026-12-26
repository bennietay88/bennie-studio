type GoogleJson = Record<string, any>;

async function requestGoogleJson(url: string, accessToken: string): Promise<GoogleJson> {
  const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" } });
  const payload = await response.json().catch(() => ({})) as GoogleJson;
  if (!response.ok) {
    const error = new Error("GOOGLE_BUSINESS_PROFILE_API_FAILED");
    (error as any).statusCode = response.status;
    throw error;
  }
  return payload;
}

const ACCOUNT_NAME = /^accounts\/[A-Za-z0-9_-]+$/;
const LOCATION_NAME = /^locations\/[A-Za-z0-9_-]+$/;

export function isGoogleBusinessAccountName(value: string) {
  return ACCOUNT_NAME.test(String(value || ""));
}

export function isGoogleBusinessLocationName(value: string) {
  return LOCATION_NAME.test(String(value || ""));
}

export async function listGoogleBusinessAccounts(accessToken: string) {
  const accounts: GoogleJson[] = [];
  let pageToken = "";
  for (let page = 0; page < 10; page += 1) {
    const params = new URLSearchParams({ pageSize: "20" });
    if (pageToken) params.set("pageToken", pageToken);
    const payload = await requestGoogleJson("https://mybusinessaccountmanagement.googleapis.com/v1/accounts?" + params.toString(), accessToken);
    if (Array.isArray(payload.accounts)) accounts.push(...payload.accounts);
    pageToken = String(payload.nextPageToken || "");
    if (!pageToken) break;
  }
  return accounts;
}

export async function listGoogleBusinessLocations(accessToken: string, accountName: string) {
  if (!isGoogleBusinessAccountName(accountName)) throw new Error("GOOGLE_BUSINESS_ACCOUNT_INVALID");
  const readMask = "name,title,websiteUri,storefrontAddress,phoneNumbers,primaryCategory,metadata";
  const locations: GoogleJson[] = [];
  let pageToken = "";
  for (let page = 0; page < 10; page += 1) {
    const params = new URLSearchParams({ readMask, pageSize: "100" });
    if (pageToken) params.set("pageToken", pageToken);
    const url = "https://mybusinessbusinessinformation.googleapis.com/v1/" + accountName + "/locations?" + params.toString();
    const payload = await requestGoogleJson(url, accessToken);
    if (Array.isArray(payload.locations)) locations.push(...payload.locations);
    pageToken = String(payload.nextPageToken || "");
    if (!pageToken) break;
  }
  return locations;
}

export async function listGoogleBusinessReviews(accessToken: string, locationName: string) {
  if (!isGoogleBusinessLocationName(locationName)) throw new Error("GOOGLE_BUSINESS_LOCATION_INVALID");
  const url = "https://businessprofilereviews.googleapis.com/v1alpha/" + locationName + "/reviews?pageSize=50&orderBy=updateTime%20desc";
  const payload = await requestGoogleJson(url, accessToken);
  return Array.isArray(payload.reviews) ? payload.reviews : [];
}

export async function getGoogleBusinessReviewSummary(accessToken: string, locationName: string) {
  if (!isGoogleBusinessLocationName(locationName)) throw new Error("GOOGLE_BUSINESS_LOCATION_INVALID");
  return requestGoogleJson("https://businessprofilereviews.googleapis.com/v1alpha/" + locationName + "/reviewSummary", accessToken);
}

export function safeGoogleBusinessLocation(location: GoogleJson) {
  return {
    name: String(location.name || ""),
    title: String(location.title || ""),
    websiteUri: String(location.websiteUri || ""),
    storefrontAddress: location.storefrontAddress || null,
    phoneNumbers: location.phoneNumbers || null,
    primaryCategory: location.primaryCategory || null,
    metadata: location.metadata || null,
  };
}
