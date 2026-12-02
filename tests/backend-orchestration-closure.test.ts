import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWebsiteAuditService } from "../server/websiteAuditService.ts";
import { registerPreviewIntakeRoutes } from "../server/previewIntakeRoutes.ts";
import { registerPublicCheckoutRoutes } from "../server/publicCheckoutRoutes.ts";
import { registerSalesExecutionRoutes, registerSalesAdministrationRoutes } from "../server/salesAutomationRoutes.ts";
test("audit status checks use the same pinned fetch service and reject non-public URL schemes",async()=>{
 const s=createWebsiteAuditService({} as any);
 await assert.rejects(s.assertPublicAuditUrl("file:///etc/passwd"),/INVALID_AUDIT_URL/);
 await assert.rejects(s.assertPublicAuditUrl("https://user:pass@example.com"),/INVALID_AUDIT_URL/);
 assert.equal(typeof s.safeStatus,"function");assert.equal(typeof s.buildPreviewProfileFromWebsite,"function");
});
test("extracted domains retain one route registration and middleware order",()=>{
 const rows:any[]=[];const app={post:(...a:any[])=>rows.push(["POST",...a]),get:(...a:any[])=>rows.push(["GET",...a]),patch:(...a:any[])=>rows.push(["PATCH",...a])};const auth=()=>{};const rate=()=>()=>{};
 const deps={app,authenticate:auth,rateLimit:rate} as any;
 registerPreviewIntakeRoutes(deps);registerPublicCheckoutRoutes(deps);registerSalesExecutionRoutes(deps);registerSalesAdministrationRoutes(deps);
 const routes=rows.map(r=>r[0]+" "+r[1]);
 assert.equal(new Set(routes).size,routes.length);
 assert.ok(routes.includes("POST /api/public/preview-intake"));
 assert.ok(routes.includes("POST /api/public/plan-checkout"));
 assert.ok(routes.includes("POST /api/preview-checkout/claim"));
 assert.ok(routes.includes("GET /api/cron/sales-automation"));
 assert.ok(rows.find(r=>r[1]==="/api/preview-checkout/claim")?.includes(auth));
 const api=readFileSync("api/index.ts","utf8");
 for(const name of ["registerPreviewIntakeRoutes","registerPublicCheckoutRoutes","registerSalesExecutionRoutes","registerSalesAdministrationRoutes"])assert.equal((api.match(new RegExp(name+"\\(\\{","g"))||[]).length,1);
});
