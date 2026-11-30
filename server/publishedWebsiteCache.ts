import { createHash } from "node:crypto";

export const PUBLISHED_WEBSITE_CACHE_TTL_SECONDS = 300;
export const MAX_CACHED_PUBLISHED_WEBSITE_BYTES = 1_000_000;

export interface PublishedWebsiteCache {
  get(key: string): Promise<unknown>;
  set(key: string, value: string, options: { ex: number }): Promise<unknown>;
}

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
): Promise<T | null> {
  const key = cache ? cacheKey(site) : null;
  if (key && cache) {
    try {
      const hit = parseCachedContent(await cache.get(key), site);
      if (hit) return hit as T;
    } catch {
      // The cache is an optimization. A cache outage falls through to the
      // authoritative, already-authorized database read.
    }
  }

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
    // Cache write failures must not make an eligible published site unavailable.
  }
  return content;
}
