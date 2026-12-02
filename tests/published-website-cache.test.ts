import assert from "node:assert/strict";
import test from "node:test";
import {
  loadPublishedWebsiteContent,
  MAX_CACHED_PUBLISHED_WEBSITE_BYTES,
  PUBLISHED_WEBSITE_CACHE_TTL_SECONDS,
  type PublishedWebsiteCache,
} from "../server/publishedWebsiteCache.ts";

const site = { id: "site-1", business_id: "business-1", updated_at: "2026-11-29T10:00:00.000Z" };

function memoryCache() {
  const entries = new Map<string, string>();
  const calls: any[] = [];
  const cache: PublishedWebsiteCache = {
    async get(key) { calls.push(["get", key]); return entries.get(key) ?? null; },
    async set(key, value, options) { calls.push(["set", key, options]); entries.set(key, value); },
  };
  return { cache, entries, calls };
}

test("public website snapshots are cached by tenant, site and updated version", async () => {
  const { cache, calls } = memoryCache();
  const body = { ...site, pages: [{ title: "Published" }] };
  let reads = 0;
  const first = await loadPublishedWebsiteContent(cache, site, async () => { reads++; return body; });
  const second = await loadPublishedWebsiteContent(cache, site, async () => { reads++; return null; });
  assert.deepEqual(first, body);
  assert.deepEqual(second, body);
  assert.equal(reads, 1);
  assert.equal(calls[0][0], "get");
  assert.equal(calls[1][0], "set");
  assert.deepEqual(calls[1][2], { ex: PUBLISHED_WEBSITE_CACHE_TTL_SECONDS });
  assert.match(calls[0][1], /^bs:published-site:v1:[a-f0-9]{64}$/);
});

test("updated content uses a new cache key, and unversioned sites bypass the cache", async () => {
  const { cache, calls } = memoryCache();
  const body = { ...site, pages: ["old"] };
  await loadPublishedWebsiteContent(cache, site, async () => body);
  const updatedSite = { ...site, updated_at: "2026-11-29T10:01:00.000Z" };
  let reads = 0;
  await loadPublishedWebsiteContent(cache, updatedSite, async () => { reads++; return { ...updatedSite, pages: ["new"] }; });
  const callCount = calls.length;
  const noVersion = { id: "site-2", business_id: "business-1", updated_at: null };
  const fallback = await loadPublishedWebsiteContent<any>(cache, noVersion, async () => ({ ...noVersion, pages: [] }));
  assert.equal(reads, 1);
  assert.equal(calls.length, callCount);
  assert.deepEqual(fallback?.pages, []);
});

test("cache keys separate tenants even when site and version identifiers collide", async () => {
  const { cache, calls } = memoryCache();
  const otherTenant = { ...site, business_id: "another-business" };
  await loadPublishedWebsiteContent(cache, site, async () => ({ ...site, pages: ["tenant one"] }));
  await loadPublishedWebsiteContent(cache, otherTenant, async () => ({ ...otherTenant, pages: ["tenant two"] }));
  assert.notEqual(calls[0][1], calls[2][1]);
  assert.deepEqual(JSON.parse((await cache.get(calls[0][1] as string)) as string).pages, ["tenant one"]);
  assert.deepEqual(JSON.parse((await cache.get(calls[2][1] as string)) as string).pages, ["tenant two"]);
});

test("cache outages, identity mismatches and oversized snapshots fall back safely", async () => {
  const failedCache: PublishedWebsiteCache = {
    async get() { throw new Error("unavailable"); },
    async set() { throw new Error("unavailable"); },
  };
  let reads = 0;
  const body = { ...site, pages: ["still available"] };
  assert.deepEqual(await loadPublishedWebsiteContent(failedCache, site, async () => { reads++; return body; }), body);

  const { cache, entries } = memoryCache();
  const wrongIdentity = { ...site, id: "another-site", pages: ["private"] };
  await loadPublishedWebsiteContent(cache, site, async () => wrongIdentity);
  assert.equal(entries.size, 0);

  const oversized = { ...site, content: "x".repeat(MAX_CACHED_PUBLISHED_WEBSITE_BYTES) };
  await loadPublishedWebsiteContent(cache, site, async () => oversized);
  assert.equal(entries.size, 0);
  assert.equal(reads, 1);
});

test("concurrent requests coalesce a versioned content miss", async () => {
  const { cache, calls } = memoryCache();
  let reads = 0;
  const body = { ...site, pages: ["published"] };
  const results = await Promise.all(Array.from({ length: 30 }, () => loadPublishedWebsiteContent(cache, site, async () => { reads++; await Promise.resolve(); return body; }, "host-a")));
  assert.equal(reads, 1);
  assert.equal(calls.filter(call => call[0] === "get").length, 1);
  assert.ok(results.every(result => result === body));
});
test("parallel eligibility scopes and versions are not coalesced", async () => {
  const { cache } = memoryCache();
  let reads = 0;
  const load = async (s: typeof site) => { reads++; return s; };
  const changed = { ...site, updated_at: "2026-12-02T00:00:00Z" };
  await Promise.all([loadPublishedWebsiteContent(cache, site, () => load(site), "a"), loadPublishedWebsiteContent(cache, site, () => load(site), "b"), loadPublishedWebsiteContent(cache, changed, () => load(changed), "a")]);
  assert.equal(reads, 3);
});
test("a rejected miss releases the in-flight entry for a retry", async () => {
  const { cache } = memoryCache();
  await assert.rejects(loadPublishedWebsiteContent(cache, site, async () => { throw Error("db unavailable"); }), /db unavailable/);
  assert.deepEqual(await loadPublishedWebsiteContent(cache, site, async () => site), site);
});

test("cache telemetry is outcome-only and cannot interfere with content delivery",async()=>{
 const {cache}=memoryCache();const outcomes:string[]=[];
 const body={...site,pages:["published"]};
 await loadPublishedWebsiteContent(cache,site,async()=>body,"public",outcome=>outcomes.push(outcome));
 await loadPublishedWebsiteContent(cache,site,async()=>null,"public",outcome=>outcomes.push(outcome));
 assert.deepEqual(outcomes,["miss","hit"]);
 assert.deepEqual(await loadPublishedWebsiteContent(cache,site,async()=>null,"public",()=>{throw Error("metrics unavailable");}),body);
});
