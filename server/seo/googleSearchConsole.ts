import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type SeoOAuthState = {
  nonce: string;
  businessId: string;
  projectId: string;
  userId: string;
  issuedAt: number;
};

const requiredSecret = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(name + "_NOT_CONFIGURED");
  return value;
};

export function encryptGoogleRefreshToken(refreshToken: string) {
  if (!refreshToken) throw new Error("GOOGLE_REFRESH_TOKEN_REQUIRED");
  const key = createHash("sha256").update(requiredSecret("SEO_TOKEN_ENCRYPTION_KEY")).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  return JSON.stringify({ version: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") });
}

export function decryptGoogleRefreshToken(payload: string) {
  const record = JSON.parse(payload);
  if (record?.version !== 1 || !record.iv || !record.tag || !record.data) throw new Error("GOOGLE_CREDENTIAL_FORMAT_INVALID");
  const key = createHash("sha256").update(requiredSecret("SEO_TOKEN_ENCRYPTION_KEY")).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(record.iv, "base64"));
  decipher.setAuthTag(Buffer.from(record.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(record.data, "base64")), decipher.final()]).toString("utf8");
}

export function signSeoOAuthState(state: SeoOAuthState) {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  const signature = createHmac("sha256", requiredSecret("SEO_OAUTH_STATE_SECRET")).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function verifySeoOAuthState(value: string, now = Date.now()): SeoOAuthState {
  const [payload, signature, extra] = String(value || "").split(".");
  if (!payload || !signature || extra) throw new Error("GOOGLE_OAUTH_STATE_INVALID");
  const expected = createHmac("sha256", requiredSecret("SEO_OAUTH_STATE_SECRET")).update(payload).digest();
  const received = Buffer.from(signature, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) throw new Error("GOOGLE_OAUTH_STATE_INVALID");
  const state = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SeoOAuthState;
  if (!state.nonce || !state.businessId || !state.projectId || !state.userId || !Number.isFinite(state.issuedAt)) throw new Error("GOOGLE_OAUTH_STATE_INVALID");
  if (state.issuedAt > now + 30_000 || now - state.issuedAt > 10 * 60_000) throw new Error("GOOGLE_OAUTH_STATE_EXPIRED");
  return state;
}

export function findMatchingSearchConsoleProperty(properties: Array<{ siteUrl?: string; permissionLevel?: string }>, projectDomain: string) {
  let target: URL;
  try { target = new URL(/^https?:\/\//i.test(projectDomain) ? projectDomain : "https://" + projectDomain); }
  catch { throw new Error("SEO_PROJECT_DOMAIN_INVALID"); }
  const targetHost = target.hostname.toLowerCase().replace(/^www\./, "");
  const normalizePath = (value: string) => value.replace(/\/+$/, "") || "/";
  return properties.find((property) => {
    const siteUrl = String(property.siteUrl || "");
    if (siteUrl.startsWith("sc-domain:")) return siteUrl.slice("sc-domain:".length).toLowerCase().replace(/^www\./, "") === targetHost;
    try {
      const url = new URL(siteUrl);
      return url.hostname.toLowerCase().replace(/^www\./, "") === targetHost &&
        url.protocol === target.protocol &&
        normalizePath(url.pathname) === normalizePath(target.pathname);
    } catch { return false; }
  }) || null;
}

export async function exchangeGoogleAuthorizationCode(input: { code: string; redirectUri: string }) {
  const body = new URLSearchParams({
    code: input.code,
    client_id: requiredSecret("GOOGLE_SEARCH_CONSOLE_CLIENT_ID"),
    client_secret: requiredSecret("GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET"),
    redirect_uri: input.redirectUri,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const payload = await response.json().catch(() => ({})) as any;
  if (!response.ok || !payload.access_token) throw new Error("GOOGLE_OAUTH_TOKEN_EXCHANGE_FAILED");
  return payload as { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  const body = new URLSearchParams({
    client_id: requiredSecret("GOOGLE_SEARCH_CONSOLE_CLIENT_ID"),
    client_secret: requiredSecret("GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET"),
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const payload = await response.json().catch(() => ({})) as any;
  if (!response.ok || !payload.access_token) throw new Error("GOOGLE_OAUTH_REFRESH_FAILED");
  return String(payload.access_token);
}

export async function revokeGoogleRefreshToken(refreshToken: string) {
  if (!refreshToken) return;
  const body = new URLSearchParams({ token: refreshToken });
  const response = await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok && response.status !== 400) throw new Error("GOOGLE_OAUTH_REVOKE_FAILED");
}

export async function listGoogleSearchConsoleProperties(accessToken: string) {
  const response = await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: { Authorization: "Bearer " + accessToken } });
  const payload = await response.json().catch(() => ({})) as any;
  if (!response.ok) throw new Error("GOOGLE_SEARCH_CONSOLE_PROPERTIES_FAILED");
  return Array.isArray(payload.siteEntry) ? payload.siteEntry : [];
}

export async function queryGoogleSearchAnalytics(input: { accessToken: string; siteUrl: string; startDate: string; endDate: string }) {
  const url = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(input.siteUrl) + "/searchAnalytics/query";
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + input.accessToken, "Content-Type": "application/json" },
    body: JSON.stringify({
      startDate: input.startDate,
      endDate: input.endDate,
      dimensions: ["date", "query", "page", "country", "device"],
      type: "web",
      dataState: "final",
      rowLimit: 25_000,
    }),
  });
  const payload = await response.json().catch(() => ({})) as any;
  if (!response.ok) throw new Error("GOOGLE_SEARCH_CONSOLE_QUERY_FAILED");
  return Array.isArray(payload.rows) ? payload.rows : [];
}

export function isoDateDaysAgo(days: number, from = new Date()) {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() - Math.max(0, Math.floor(days)));
  return date.toISOString().slice(0, 10);
}


export function isGoogleSearchConsoleMetricDate(value: string) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(value || ""))) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
