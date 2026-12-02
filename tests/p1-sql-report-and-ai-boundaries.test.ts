import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSqlTrafficReport, summarizeTrafficReferrers } from "../server/platformTrafficReport.ts";
import { readFileSync } from "node:fs";
test("grouped SQL referrers preserve JavaScript normalization and totals",()=>{
 const rows=[{referrer:"https://www.example.com/a",count:3},{referrer:"https://example.com/b",count:2},{referrer:null,count:1}];
 assert.deepEqual(summarizeTrafficReferrers(rows),[{source:"example.com",count:5},{source:"Direct / unknown",count:1}]);
 const result=normalizeSqlTrafficReport({success:true,aggregate:{},topPages:[],trend:[],recentEvents:[],referrers:rows});
 assert.equal(result.sources[0].count,5);assert.equal("referrers" in result,false);
 assert.throws(()=>normalizeSqlTrafficReport({success:true}),/INVALID_PLATFORM_TRAFFIC_REPORT/);
});
test("SQL reporting defaults on with rollback and service_role-only access",()=>{
 const api=readFileSync("api/index.ts","utf8");
 const sql=readFileSync("supabase/migrations/20261202020000_platform_traffic_report.sql","utf8");
 const route=readFileSync("server/platformTrafficRoutes.ts","utf8");
 assert.match(api,/registerPlatformMetricsRoutes\(/);
 assert.match(readFileSync("server/platformMetricsRoutes.ts","utf8"),/createPlatformTrafficHandler\(supabaseAdmin, safeErrorMessage\)/);
 assert.match(route,/return value !== "false"/);
 assert.match(sql,/security invoker set search_path = ''/i);
 assert.match(sql,/revoke all on function[\s\S]*from public,anon,authenticated/i);
 assert.match(sql,/grant execute on function[\s\S]*to service_role/i);
});
test("paid customer AI uses current plan resolution and bounded provider attempts",()=>{
 const ai=readFileSync("server/customerAiGenerationRoutes.ts","utf8");
 assert.match(ai,/queryCurrentAiSubscription\(supabaseAdmin, userId/);
 assert.match(ai,/timeout: 35_000, maxRetries: 0/);
 assert.match(ai,/refund_ai_credits/);
 assert.doesNotMatch(ai,/details: err\.message/);
});
