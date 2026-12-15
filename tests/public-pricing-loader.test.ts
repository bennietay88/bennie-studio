import test from "node:test";
import assert from "node:assert/strict";
import { createPublicPricingLoader, completeVerifiedPublicCatalogue } from "../src/lib/publicPricingLoader.ts";
const response = (market = "INTL", currency = "USD") => ({ ok: true, json: async () => ({ products: [{ slug: "managed-website", price: { market, currency, monthlyPrice: 99 } }] }) }) as Response;
test("concurrent live pricing requests share only an in-flight read, not cached prices", async () => {
  let calls = 0;
  const load = createPublicPricingLoader(async (_url, init) => { calls++; assert.equal(init?.cache, "no-store"); return response(); });
  const [a,b] = await Promise.all([load("INTL"),load("INTL")]);
  assert.equal(a,b); assert.equal(calls,1); assert.equal(a[0].prices[0].monthlyPrice,99);
  await load("INTL"); assert.equal(calls,2);
});
test("pricing retries one transient request failure before returning verified rates", async () => {
  let calls = 0;
  const load = createPublicPricingLoader(async () => { calls++; if(calls===1) throw Error("offline"); return response(); });
  const products = await load("INTL");
  assert.equal(calls, 2);
  assert.equal(products[0].prices[0].monthlyPrice, 99);
});
test("pricing retries an incomplete self-serve catalog before showing rates unavailable", async () => {
  let calls = 0;
  const load = createPublicPricingLoader(async () => {
    calls++;
    return calls === 1
      ? ({ ok: true, json: async () => ({ products: [{ slug: "managed-website", salesMotion: "self_serve", price: null }] }) } as Response)
      : response();
  });
  const products = await load("INTL");
  assert.equal(calls, 2);
  assert.equal(products[0].prices[0].monthlyPrice, 99);
});
test("pricing rejects unverified currency or market", async () => {
  const load = createPublicPricingLoader(async () => response("MY", "MYR"));
  assert.deepEqual((await load("INTL"))[0].prices, []);
});
test("pricing requests are bounded even when the fetch adapter ignores abort", async () => {
  let calls = 0;
  const load = createPublicPricingLoader(async () => { calls++; return new Promise<Response>(() => {}); }, 10);
  await assert.rejects(load("INTL"), /too long/);
  assert.equal(calls, 2);
});

test("partial catalogue never exposes historical fallback prices for missing plans",()=>{
  const result=completeVerifiedPublicCatalogue([]);
  assert.equal(result.length,5);
  assert.ok(result.every(p=>p.prices.length===0));
});
test("public catalogue rejects incomplete money and commitment fields",async()=>{
  const load=createPublicPricingLoader(async()=>response());
  const result=completeVerifiedPublicCatalogue(await load("INTL"));
  assert.ok(result.every(p=>p.prices.length===0));
});
