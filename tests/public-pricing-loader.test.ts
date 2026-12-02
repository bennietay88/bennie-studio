import test from "node:test";
import assert from "node:assert/strict";
import { createPublicPricingLoader } from "../src/lib/publicPricingLoader.ts";
const response = (market = "INTL", currency = "USD") => ({ ok: true, json: async () => ({ products: [{ slug: "managed-website", price: { market, currency, monthlyPrice: 99 } }] }) }) as Response;
test("concurrent live pricing requests share only an in-flight read, not cached prices", async () => {
  let calls = 0;
  const load = createPublicPricingLoader(async (_url, init) => { calls++; assert.equal(init?.cache, "no-store"); return response(); });
  const [a,b] = await Promise.all([load("INTL"),load("INTL")]);
  assert.equal(a,b); assert.equal(calls,1); assert.equal(a[0].prices[0].monthlyPrice,99);
  await load("INTL"); assert.equal(calls,2);
});
test("pricing rejects unverified currency or market and retries failed requests", async () => {
  let calls = 0;
  const load = createPublicPricingLoader(async () => { calls++; if(calls===1) throw Error("offline"); return calls===2 ? response("MY","MYR") : response("INTL","MYR"); });
  await assert.rejects(load("INTL"), /offline/);
  assert.deepEqual((await load("INTL"))[0].prices,[]);
  assert.deepEqual((await load("INTL"))[0].prices,[]);
});
test("pricing requests are bounded even when the fetch adapter ignores abort", async () => {
  const load = createPublicPricingLoader(async () => new Promise<Response>(() => {}), 10);
  await assert.rejects(load("INTL"), /too long/);
});
