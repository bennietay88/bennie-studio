/**
 * Deduplicate short-lived public configuration requests across the application shell
 * and marketing pages. Never persist server configuration indefinitely in localStorage.
 * Brief failure cooldown prevents repeated invocations during an outage.
 */
let request: Promise<Record<string, any> | null> | null = null;
let cached: Record<string, any> | null = null;
let expiresAt = 0;
const CACHE_MS = 60_000;
const FAILURE_COOLDOWN_MS = 15_000;
let retryAfter = 0;

export async function getPublicSiteConfig(): Promise<Record<string, any> | null> {
  if (cached && Date.now() < expiresAt) return cached;
  if (request) return request;
  if (Date.now() < retryAfter) return null;
  request = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    try {
      const response = await fetch("/api/public/site-config", { signal: controller.signal });
      if (!response.ok) throw new Error("Public site settings unavailable");
      const result = await response.json();
      if (!result || typeof result !== "object") return null;
      cached = result as Record<string, any>;
      expiresAt = Date.now() + CACHE_MS;
      retryAfter = 0;
      return cached;
    } catch (error) {
      retryAfter = Date.now() + FAILURE_COOLDOWN_MS;
      throw error;
    } finally {
      clearTimeout(timeout);
      request = null;
    }
  })();
  return request;
}
