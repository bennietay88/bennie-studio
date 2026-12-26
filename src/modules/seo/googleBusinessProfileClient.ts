type GoogleIdentityTokenResponse = {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
};

type GoogleTokenClient = {
  requestAccessToken: (options?: { prompt?: string }) => void;
};

type GoogleIdentityServices = {
  accounts: {
    oauth2: {
      initTokenClient: (options: {
        client_id: string;
        scope: string;
        callback: (response: GoogleIdentityTokenResponse) => void;
        error_callback?: (error: { type?: string; message?: string }) => void;
      }) => GoogleTokenClient;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

export type GoogleBusinessProfileAccess = {
  accessToken: string;
  expiresAt: number;
};

export type GoogleBusinessProfileLocation = {
  name: string;
  title: string;
  websiteUri: string;
  storefrontAddress: any;
  phoneNumbers: any;
  primaryCategory: any;
  accountName?: string;
};

let identityScriptPromise: Promise<void> | null = null;

export function isGoogleBusinessProfileTokenActive(expiresAt: number, now = Date.now()) {
  return Number.isFinite(expiresAt) && expiresAt > now + 30_000;
}

export function isGoogleBusinessAccountName(value: string) {
  return /^accounts\/[A-Za-z0-9_-]+$/.test(String(value || ""));
}

export function isGoogleBusinessLocationName(value: string) {
  return /^locations\/[A-Za-z0-9_-]+$/.test(String(value || ""));
}

export function normalizeGoogleBusinessProfileLocation(location: Record<string, any>): GoogleBusinessProfileLocation {
  return {
    name: String(location.name || ""),
    title: String(location.title || ""),
    websiteUri: String(location.websiteUri || ""),
    storefrontAddress: location.storefrontAddress || null,
    phoneNumbers: location.phoneNumbers || null,
    primaryCategory: location.primaryCategory || null,
  };
}

async function loadGoogleIdentityServices() {
  if (window.google?.accounts?.oauth2) return;
  if (!identityScriptPromise) {
    identityScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.getElementById("google-identity-services") as HTMLScriptElement | null;
      const script = existing || document.createElement("script");
      script.id = "google-identity-services";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => window.google?.accounts?.oauth2 ? resolve() : reject(new Error("Google Identity Services did not initialize."));
      script.onerror = () => reject(new Error("Could not load Google Identity Services."));
      if (!existing) document.head.appendChild(script);
    }).catch((error) => {
      identityScriptPromise = null;
      throw error;
    });
  }
  await identityScriptPromise;
}

export async function requestGoogleBusinessProfileAccessToken(clientId: string): Promise<GoogleBusinessProfileAccess> {
  if (!clientId || !clientId.endsWith(".apps.googleusercontent.com")) throw new Error("Google Business Profile OAuth client ID is not configured.");
  await loadGoogleIdentityServices();
  return new Promise((resolve, reject) => {
    const tokenClient = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/business.manage",
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || "Google sign-in did not return an access token."));
          return;
        }
        const expiresIn = Math.max(60, Number(response.expires_in) || 3600);
        resolve({ accessToken: response.access_token, expiresAt: Date.now() + expiresIn * 1000 });
      },
      error_callback: (error) => reject(new Error(error.message || "Google sign-in was cancelled or blocked.")),
    });
    tokenClient.requestAccessToken({ prompt: "consent" });
  });
}

async function googleBusinessProfileRequest<T>(url: string, accessToken: string): Promise<T> {
  if (!accessToken) throw new Error("Sign in to Google Business Profile before retrieving data.");
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("Google denied this request. Confirm API approval, enabled APIs and access to the selected Business Profile.");
    throw new Error("Google Business Profile API request failed (" + response.status + ").");
  }
  return payload as T;
}

export async function listGoogleBusinessAccounts(accessToken: string) {
  const accounts: Array<Record<string, any>> = [];
  let pageToken = "";
  for (let page = 0; page < 10; page += 1) {
    const params = new URLSearchParams({ pageSize: "20" });
    if (pageToken) params.set("pageToken", pageToken);
    const payload = await googleBusinessProfileRequest<{ accounts?: Array<Record<string, any>>; nextPageToken?: string }>(
      "https://mybusinessaccountmanagement.googleapis.com/v1/accounts?" + params.toString(), accessToken,
    );
    if (Array.isArray(payload.accounts)) accounts.push(...payload.accounts);
    pageToken = String(payload.nextPageToken || "");
    if (!pageToken) break;
  }
  return accounts;
}

export async function listGoogleBusinessLocations(accessToken: string, accountName: string) {
  if (!isGoogleBusinessAccountName(accountName)) throw new Error("Invalid Google Business Profile account.");
  const locations: GoogleBusinessProfileLocation[] = [];
  let pageToken = "";
  for (let page = 0; page < 10; page += 1) {
    const params = new URLSearchParams({ readMask: "name,title,websiteUri,storefrontAddress,phoneNumbers,primaryCategory", pageSize: "100" });
    if (pageToken) params.set("pageToken", pageToken);
    const payload = await googleBusinessProfileRequest<{ locations?: Array<Record<string, any>>; nextPageToken?: string }>(
      "https://mybusinessbusinessinformation.googleapis.com/v1/" + accountName + "/locations?" + params.toString(), accessToken,
    );
    if (Array.isArray(payload.locations)) locations.push(...payload.locations.map(normalizeGoogleBusinessProfileLocation).map((location) => ({ ...location, accountName })));
    pageToken = String(payload.nextPageToken || "");
    if (!pageToken) break;
  }
  return locations;
}

export async function listGoogleBusinessReviews(accessToken: string, locationName: string) {
  if (!isGoogleBusinessLocationName(locationName)) throw new Error("Invalid Google Business Profile location.");
  const params = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc" });
  const payload = await googleBusinessProfileRequest<{ reviews?: Array<Record<string, any>> }>(
    "https://businessprofilereviews.googleapis.com/v1alpha/" + locationName + "/reviews?" + params.toString(), accessToken,
  );
  return Array.isArray(payload.reviews) ? payload.reviews : [];
}

export async function getGoogleBusinessReviewSummary(accessToken: string, locationName: string) {
  if (!isGoogleBusinessLocationName(locationName)) throw new Error("Invalid Google Business Profile location.");
  return googleBusinessProfileRequest<Record<string, any>>(
    "https://businessprofilereviews.googleapis.com/v1alpha/" + locationName + "/reviewSummary", accessToken,
  );
}
