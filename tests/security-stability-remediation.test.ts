import { test } from "node:test";
import assert from "node:assert/strict";
import { createAuthenticateRequest } from "../server/authenticateRequest.js";
import { isSensitiveRateLimit, SharedAbuseProtection } from "../server/sharedAbuseProtection.js";
import { registerPublicProspectPreviewRoutes } from "../server/publicProspectPreviewRoutes.js";
import { registerDashboardSummaryRoutes } from "../server/dashboardSummaryRoutes.js";

function response() {
  return { code: 200, body: undefined as any, status(code: number) { this.code = code; return this; }, json(body: any) { this.body = body; return this; } };
}

test("auth rejects non-Bearer, duplicate and oversized authorization headers without provider access", async () => {
  let calls = 0;
  const auth = createAuthenticateRequest({auth: {getUser: async () => { calls++; return {data: {user: {id: "user"}}, error: null}; }}});
  for (const authorization of ["Basic abc", "Bearer one two", "Bearer one,other", "Bearer " + "x".repeat(8193), ["Bearer abc"]]) {
    const res = response();
    await auth({ headers: {authorization} }, res, () => assert.fail("unauthorized request advanced"));
    assert.equal(res.code, 401);
  }
  assert.equal(calls, 0);
  let advanced = false;
  await auth({headers:{authorization:"Bearer valid"}}, response(), () => { advanced = true; });
  assert.equal(advanced, true);
  assert.equal(calls, 1);
});

test("sensitive integration and AI rate limits fail closed without shared backend", async () => {
  const guard = new SharedAbuseProtection({requireShared: true});
  for (const keyPrefix of ["preview-site-burst-v3", "prospect-preview-read", "lead-webhook", "ai-generate", "customer-ai-queue", "ai-queue-worker"]) {
    assert.equal(isSensitiveRateLimit(keyPrefix), true, keyPrefix);
    assert.equal((await guard.consume({keyPrefix, identity:"fixture", max: 1, windowMs:1000, sensitive:isSensitiveRateLimit(keyPrefix)})).status, "unavailable");
  }
  assert.equal(isSensitiveRateLimit("preview-checkout-status"), false);
});

test("sales preview cannot resolve unrelated, converted, revoked or expired websites", async () => {
  const lead = {business_id:"biz", preview_id:"preview-original", name:"Fixture", raw_fields:{previewPublishedAt:new Date().toISOString(),previewBusinessId:"biz",previewWebsiteId:"site",salesPreviewSummary:{headline:"Preview"}}};
  let row: any = lead;
  let business: any = {id:"biz",owner_id:null};
  let website: any = {id:"site",business_id:"biz",status:"published",pages:[]};
  let handler: any;
  const filters: any[] = [];
  const db = {from(table: string) { return {
    select() {return this;}, eq(key:string,value:unknown){filters.push([table,key,value]);return this;},
    contains(){return this;}, async maybeSingle(){return {data:table==="leads"?row:table==="businesses"?business:website,error:null};}
  }; }};
  registerPublicProspectPreviewRoutes({app:{get(...args:any[]){handler=args.at(-1);},post(..._args:any[]){}},rateLimit:()=>()=>{},supabaseAdmin:db,publicAppUrl:()=>"https://example.com"});
  async function request(){const res=response();await handler({params:{previewId:"preview-original"}},res);return res;}
  assert.equal((await request()).code,200);
  assert.ok(filters.some(([table,key,value])=>table==="websites"&&key==="id"&&value==="site"));
  row={...lead,raw_fields:{...lead.raw_fields,previewWebsiteId:undefined}};
  assert.equal((await request()).code,404);
  row={...lead,raw_fields:{...lead.raw_fields,previewShareExpiresAt:"2020-01-01T00:00:00Z"}};
  assert.equal((await request()).code,410);
  row={...lead,raw_fields:{...lead.raw_fields,previewShareRevokedAt:"2026-01-01T00:00:00Z"}};
  assert.equal((await request()).code,404);
  row={...lead,raw_fields:{...lead.raw_fields,previewShareToken:"s_"+"a".repeat(20)}};
  assert.equal((await request()).code,404,"internal identifier must not bypass a capability token");
  row=lead;business={id:"biz",owner_id:"customer"};
  assert.equal((await request()).code,404);
  business={id:"biz",owner_id:null};website={...website,id:"other"};
  assert.equal((await request()).code,404);
});

test("disabled dashboard account is denied before any tenant data queries", async () => {
  let handler: any;
  const db={from(table:string){assert.equal(table,"profiles");return {select(){return this;},eq(){return this;},async single(){return {data:{role:"super_admin",status:"disabled",business_id:null},error:null};}};}};
  registerDashboardSummaryRoutes({app:{get(...args:any[]){handler=args.at(-1);}},authenticate:()=>{},supabaseAdmin:db,safeErrorMessage:()=>"error"});
  const res=response();
  await handler({params:{businessId:"00000000-0000-4000-8000-000000000001"},user:{id:"disabled-user"}},res);
  assert.equal(res.code,403);
});

import { limitAuditBody } from "../server/fetchPinnedPublic.js";
test("audit response body enforces a streamed byte limit", async () => {
  const stream = (length: number) => new ReadableStream<Uint8Array>({start(controller) {controller.enqueue(new Uint8Array(length));controller.close();}});
  assert.equal((await new Response(limitAuditBody(stream(3), 3)).arrayBuffer()).byteLength, 3);
  await assert.rejects(new Response(limitAuditBody(stream(4), 3)).arrayBuffer(), /AUDIT_RESPONSE_TOO_LARGE/);
});
