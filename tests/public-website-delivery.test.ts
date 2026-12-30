import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../src/components/WebsiteRenderer.tsx", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261129140000_published_website_cache_version.sql", import.meta.url), "utf8");

test("custom-domain resolution fetches the eligible website content once and passes it into rendering", () => {
  assert.match(app, /custom-domain\/resolve\?host=.*&content=1/);
  assert.match(app, /payload\.website\.id !== payload\.websiteId/);
  assert.match(app, /payload\.website\.business_id !== payload\.businessId/);
  assert.match(app, /initialData=\{initialWebsite\}/);
});

test("public business website routes use the server delivery API; editing previews retain their scoped path", () => {
  assert.match(renderer, /\/api\/public\/websites\/"\+encodeURIComponent\(businessId\)/);
  assert.match(renderer, /\/api\/custom-domain\/resolve\?host=/);
  assert.match(renderer, /else if\(!draftPreview&&!requestedWebsiteId\)/);
  assert.match(renderer, /let query = supabase\.from\("websites"\)\.select\("id,business_id,theme,pages,seo,status,updated_at,is_primary,is_internal_pilot,archived_at"\)/);
  assert.doesNotMatch(renderer, /let query = supabase\.from\("websites"\)\.select\("\*"\)/);
  assert.match(renderer, /if \(initialData\) return/);
});

test("website updates advance the timestamp that versions published-content cache entries", () => {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.bs_touch_website_updated_at\(\)/);
  assert.match(migration, /NEW\.updated_at := clock_timestamp\(\)/);
  assert.match(migration, /BEFORE UPDATE ON public\.websites/);
  assert.match(migration, /DROP TRIGGER IF EXISTS bs_websites_updated_at/);
  assert.match(migration, /Rollback:/);
});
