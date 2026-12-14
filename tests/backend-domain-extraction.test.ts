import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerStripeWebhookRoutes } from "../server/stripeWebhookRoutes.ts";
import { registerPublicFunnelRoutes } from "../server/publicFunnelRoutes.ts";

test("Stripe webhook registers one raw-body handler and reads live settings per delivery", async()=>{
 const registered:any[]=[];let refreshes=0;let reads=0;let stripeCalls=0;
 const app={post:(...args:any[])=>registered.push(args)};
 registerStripeWebhookRoutes({app,refreshPlatformSettings:async()=>{refreshes++;},getPlatformSettings:()=>{reads++;return {};},getStripe:async()=>{stripeCalls++;throw Error("must not call Stripe without signature");}} as any);
 assert.equal(registered.length,1);assert.equal(registered[0][0],"/api/webhook");assert.equal(typeof registered[0][1],"function");
 let status=200;const res:any={status(n:number){status=n;return this;},send(){return this;}};
 await registered[0][2]({headers:{},query:{}},res);
 assert.equal(status,400);assert.equal(refreshes,1);assert.equal(reads,1);assert.equal(stripeCalls,0);
});
test("funnel domain registers the expected six endpoints with rate limits and authenticated strategy",()=>{
 const rows:any[]=[];const app={get:(...args:any[])=>rows.push(["GET",...args]),post:(...args:any[])=>rows.push(["POST",...args])};
 const auth=()=>{};const limiter=()=>()=>{};
 registerPublicFunnelRoutes({app,authenticate:auth,rateLimit:limiter} as any);
 assert.deepEqual(rows.map(r=>r.slice(0,2)),[
  ["GET","/api/public/funnels/:businessId/:funnelSlug"],
  ["POST","/api/public/funnels/:funnelId/events"],
  ["POST","/api/public/funnels/:funnelId/submit"],
  ["POST","/api/public/funnels/:funnelId/checkout"],
  ["GET","/api/public/funnels/:funnelId/checkout-status/:sessionId"],
  ["POST","/api/funnels/strategy"],
 ]);
 assert.equal(rows[5][2],auth);assert.ok(rows.every(r=>typeof r.at(-1)==="function"));
});
test("entry point excludes webhook bytes from JSON parsing and registers each domain only once",()=>{
 const api=readFileSync("api/index.ts","utf8");
 const webhook=readFileSync("server/stripeWebhookRoutes.ts","utf8");
 assert.equal((api.match(/registerStripeWebhookRoutes\(\{/g)||[]).length,1);
 assert.equal((api.match(/registerPublicFunnelRoutes\(\{/g)||[]).length,1);
 assert.match(api,/if \(req\.path === "\/api\/webhook" \|\| req\.path === "\/api\/webhooks\/resend"\) return next\(\);/);
 assert.ok(api.indexOf('return next();',api.indexOf('if (req.path === "/api/webhook"'))<api.indexOf('return express.json({limit:"3mb"})'));
 assert.match(api,/if\(req\.method==="POST"&&.*wordpress.*\)return express\.json\(\{limit:"3mb"\}\)\(req,res,next\);\s*return jsonBodyParser\(req, res, next\);/);
 assert.match(webhook,/express\.raw\(\{ type: "application\/json" \}\)/);
 assert.doesNotMatch(api,/app\.post\(\s*"\/api\/webhook"/);
});
