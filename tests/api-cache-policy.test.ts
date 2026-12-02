import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { defaultApiCachePolicy } from "../server/apiCachePolicy.js";

test("API cache default is private and allows explicit public opt-in", () => {
  const headers = new Map<string, string>();
  let nextCalls = 0;
  const response = {
    hasHeader: (name: string) => headers.has(name.toLowerCase()),
    setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
  };
  defaultApiCachePolicy({}, response, () => { nextCalls += 1; });
  assert.equal(headers.get("cache-control"), "private, no-store");
  assert.equal(nextCalls, 1);

  response.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  defaultApiCachePolicy({}, response, () => { nextCalls += 1; });
  assert.equal(headers.get("cache-control"), "public, max-age=60, stale-while-revalidate=300");
  assert.equal(nextCalls, 2);
});

test("the default API cache policy is installed before preview and route handlers", () => {
  const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
  const policy = api.indexOf('app.use("/api", defaultApiCachePolicy)');
  const preview = api.indexOf("app.use(async (req, res, next) => {");
  const routeCall = /\b(?:app\.(?:get|post|put|patch|delete)\(|register[A-Z]\w*Routes\()/g;
  const firstRoute = routeCall.exec(api)?.index ?? -1;
  assert.ok(policy > 0 && preview > policy && firstRoute > policy);
});
