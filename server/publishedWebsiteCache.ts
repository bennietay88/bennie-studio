import { createHash } from "node:crypto";

export const PUBLISHED_WEBSITE_CACHE_TTL_SECONDS = 300;
export const MAX_CACHED_PUBLISHED_WEBSITE_BYTES = 1_000_000;

export interface PublishedWebsiteCache {
  get(key: string): Promise<unknown>;
  set(key: string, value: string, options: { ex: number }): Promise<unknown>;
}

const MAX_IN_FLIGHT = 128;
export type PublishedCacheOutcome = "hit" | "miss" | "shared" | "bypass" | "read_error" | "write_error";
export type PublishedCacheObserver = (outcome: PublishedCacheOutcome) => void;
function observe(observer: PublishedCacheObserver | undefined, outcome: PublishedCacheOutcome) { try { observer?.(outcome); } catch { /* telemetry must not affect delivery */ } }
const inFlight = new WeakMap<PublishedWebsiteCache, Map<string, Promise<PublishedWebsiteVersion | null>>>();

export interface PublishedWebsiteVersion {
  id: string;
  business_id: string;
  updated_at?: string | null;
}

function cacheKey(site: PublishedWebsiteVersion): string | null {
  if (!site.id || !site.business_id || !site.updated_at) return null;
  const version = createHash("sha256")
    .update(`${site.business_id}:${site.id}:${site.updated_at}`)
    .digest("hex");
  return `bs:published-site:v1:${version}`;
}

function parseCachedContent(value: unknown, site: PublishedWebsiteVersion): Record<string, any> | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.id !== site.id || parsed.business_id !== site.business_id || parsed.updated_at !== site.updated_at) return null;
    return parsed as Record<string, any>;
  } catch {
    return null;
  }
}

/**
 * Read-through cache for public published website content. Callers must check
 * business, domain, publication, suspension and entitlement state before use.
 * The versioned key means edits never read a prior content snapshot.
 */
export async function loadPublishedWebsiteContent<T extends PublishedWebsiteVersion>(
  cache: PublishedWebsiteCache | null | undefined,
  site: T,
  load: () => Promise<T | null>,
  scope = "public",
  observer?: PublishedCacheObserver,
): Promise<T | null> {
  const key = cache ? cacheKey(site) : null;
  if (!cache || !key) { observe(observer, "bypass"); return load(); }
  let pending = inFlight.get(cache);
  if (!pending) { pending = new Map(); inFlight.set(cache, pending); }
  const flightKey = key + ":" + scope;
  const existing = pending.get(flightKey);
  if (existing) {
    const shared = await existing;
    // A version change must be re-read under this request's eligibility constraints.
    if (shared && shared.id === site.id && shared.business_id === site.business_id && shared.updated_at === site.updated_at) { observe(observer, "shared"); return shared as T; }
    return load();
  }
  if (pending.size >= MAX_IN_FLIGHT) return readThrough(cache, key, site, load, observer);
  const work = readThrough(cache, key, site, load, observer);
  pending.set(flightKey, work);
  try { return await work; } finally { if (pending.get(flightKey) === work) pending.delete(flightKey); }
}

async function readThrough<T extends PublishedWebsiteVersion>(cache: PublishedWebsiteCache, key: string, site: T, load: () => Promise<T | null>, observer?: PublishedCacheObserver): Promise<T | null> {
  if (key && cache) {
    try {
      const hit = parseCachedContent(await cache.get(key), site);
      if (hit) { observe(observer, "hit"); return hit as T; }
    } catch {
      observe(observer, "read_error");
      // The cache is an optimization. A cache outage falls through to the
      // authoritative, already-authorized database read.
    }
  }

  observe(observer, "miss");
  const content = await load();
  if (!content || !key || !cache || content.id !== site.id || content.business_id !== site.business_id || content.updated_at !== site.updated_at) {
    return content;
  }

  try {
    const serialized = JSON.stringify(content);
    if (Buffer.byteLength(serialized, "utf8") <= MAX_CACHED_PUBLISHED_WEBSITE_BYTES) {
      await cache.set(key, serialized, { ex: PUBLISHED_WEBSITE_CACHE_TTL_SECONDS });
    }
  } catch {
    observe(observer, "write_error");
    // Cache write failures must not make an eligible published site unavailable.
  }
  return content;
}
