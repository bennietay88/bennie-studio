import test from "node:test";
import assert from "node:assert/strict";
import { registerPublicProspectPreviewRoutes } from "../server/publicProspectPreviewRoutes.js";

function setup(lead: any = null, website: any = null) {
  const queries: any[] = [];
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const app: any = { get: (_path: string, _limit: any, callback: any) => { handler = callback; }, post:()=>undefined };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table, filters: [], selected: "" };
      queries.push(query);
      query.select = (columns: string) => { query.selected = columns; return query; };
      query.eq = (column: string, value: any) => { query.filters.push(["eq", column, value]); return query; };
      query.contains = (column: string, value: any) => { query.filters.push(["contains", column, value]); return query; };
      query.order = (column: string, options: any) => { query.ordering = [column, options]; return query; };
      query.limit = (value: number) => { query.limitValue = value; return query; };
      query.maybeSingle = async () => ({ data: table === "leads" ? lead : table === "businesses" ? { id: lead?.business_id, owner_id: null } : website, error: null });
      return query;
    },
  };
  registerPublicProspectPreviewRoutes({ app, rateLimit: () => () => undefined, supabaseAdmin, publicAppUrl: () => "https://app.example" });
  return { handler: handler!, queries };
}

function response() {
  return { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(body: any) { (this as any).body = body; return this; } };
}

test("public sales preview reads by short share token and returns a bounded, tenant-scoped payload", async () => {
  const token = `s_${"a".repeat(20)}`;
  const longText = "x".repeat(1000);
  const { handler, queries } = setup({
    id: "lead-1", name: "Studio", business_id: "business-1", preview_id: "preview-long-id", source: "sales_preview",
    raw_fields: {
      previewShareToken:token, previewShareIssuedAt:new Date().toISOString(), previewBusinessId: "business-1", previewWebsiteId: "website-1", businessName: longText, websiteUrl: "https://source.example", industry: "retail",
      salesPreviewSummary: { headline: longText, opportunitySummary: longText, proposedStructure: [1, 2, 3, 4, 5, 6], proofSignals: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    },
  }, { id: "website-1", business_id: "business-1", theme: {}, pages: [1, 2, 3, 4, 5, 6], seo: {}, status: "published", updated_at: "2026-01-01T00:00:00Z" });
  const res = response();
  await handler({ params: { previewId: token } }, res);
  assert.equal(res.statusCode, 200);
  const preview = (res as any).body.preview;
  assert.equal(preview.businessName.length, 160);
  assert.equal(preview.headline.length, 220);
  assert.equal(preview.opportunitySummary.length, 700);
  assert.equal(preview.proposedStructure.length, 5);
  assert.equal(preview.proofSignals.length, 8);
  assert.equal(preview.website.pages.length, 5);
  assert.deepEqual(queries[0].filters.find((filter: any[]) => filter[0] === "contains"), ["contains", "raw_fields", { previewShareToken: token }]);
  assert.ok(queries[2].filters.some((filter: any[]) => filter[1] === "business_id" && filter[2] === "business-1"));
  assert.ok(queries[2].filters.some((filter: any[]) => filter[1] === "id" && filter[2] === "website-1"));
  assert.ok(["published","draft"].includes(preview.website.status));
  assert.ok(preview.expiresAt);
  assert.equal(preview.websiteOnlyUrl,undefined);
  assert.equal(queries[2].ordering, undefined, "no latest-site fallback");
});

test("invalid public preview identifiers return not found before database access", async () => {
  const { handler, queries } = setup();
  const res = response();
  await handler({ params: { previewId: "short" } }, res);
  assert.equal(res.statusCode, 404);
  assert.deepEqual((res as any).body, { error: "Preview not found." });
  assert.deepEqual(queries, []);
});

 test("expired and invalid-date sales previews return 410 without fetching website content",async()=>{
 const token="s_"+"b".repeat(20);
 const {handler,queries}=setup({id:"lead",business_id:"business",preview_id:"legacy-id",raw_fields:{previewShareToken:token,previewPublishedAt:new Date(Date.now()-8*86400000).toISOString(),previewShareExpiresAt:new Date(Date.now()+86400000).toISOString(),previewBusinessId:"business",previewWebsiteId:"website",salesPreviewSummary:{}}});
 const res=response();await handler({params:{previewId:token}},res);assert.equal(res.statusCode,410);assert.equal(queries.length,1);
});

test("undated, invalid-dated, and revoked previews cannot disclose website content", async () => {
  const token = "s_" + "c".repeat(20);
  const base = {previewShareToken:token,previewBusinessId:"business",previewWebsiteId:"website",salesPreviewSummary:{}};
  for (const [dates,expected] of [
    [{},410],
    [{previewShareIssuedAt:"invalid"},410],
    [{previewShareIssuedAt:new Date().toISOString(),previewShareExpiresAt:"invalid"},410],
    [{previewShareIssuedAt:new Date().toISOString(),previewShareRevokedAt:new Date().toISOString()},404],
  ] as const) {
    const {handler,queries}=setup({id:"lead",business_id:"business",raw_fields:{...base,...dates}});
    const res=response();await handler({params:{previewId:token}},res);
    assert.equal(res.statusCode,expected);
    assert.equal(queries.length,1);
  }
});

test("renewal requests create a deduplicated review task without renewing a token", async () => {
  const token="s_"+"d".repeat(20);
  const prospectId="00000000-0000-4000-8000-000000000001";
  let renewal:any;
  const tasks:any[]=[];
  const tables:string[]=[];
  let revoked=false;
  const db={from(table:string){
    tables.push(table);
    const q:any={select(){return q;},eq(){return q;},contains(){return q;},is(){return q;},
      async maybeSingle(){return {error:null,data:table==="leads"?{id:"lead",business_id:"business",raw_fields:{previewShareToken:token,prospectId,...(revoked?{previewShareRevokedAt:"2026-01-01"}:{})}}:{id:prospectId,deleted_at:null,converted_business_id:null}};},
      async upsert(task:any,options:any){tasks.push({task,options});return {error:null};}
    };return q;
  }};
  registerPublicProspectPreviewRoutes({app:{get(){},post(_path:string,_limit:any,callback:any){renewal=callback;}},rateLimit:()=>()=>{},supabaseAdmin:db,publicAppUrl:()=>"https://app.example"});
  const request={params:{previewId:token},body:{email:"Customer@Example.com",kind:"new_link"}};
  const first=response();await renewal(request,first);assert.equal(first.statusCode,200);
  const second=response();await renewal(request,second);assert.equal(second.statusCode,200);
  assert.equal(tasks[0].task.id,tasks[1].task.id);
  assert.equal(tasks[0].options.ignoreDuplicates,true);
  assert.equal(tasks[0].task.task_type,"preview_renewal");
  assert.equal(tasks[0].task.metadata.requesterEmail,"customer@example.com");
  assert.deepEqual([...new Set(tables)],["leads","prospects","sales_tasks"]);
  revoked=true;const denied=response();await renewal(request,denied);assert.equal(denied.statusCode,404);
  assert.equal(tasks.length,2);
  const invalid=response();await renewal({...request,body:{email:"invalid",kind:"new_link"}},invalid);assert.equal(invalid.statusCode,400);
  assert.equal(tasks.length,2);
});

test("active staff inspections do not mark the prospect preview as viewed", async()=>{
 const token="s_"+"e".repeat(20),issued=new Date().toISOString();let viewedWrites=0;let viewed:any;
 const raw={previewShareToken:token,previewShareIssuedAt:issued,previewShareExpiresAt:new Date(Date.now()+3*86400000).toISOString()};
 const db:any={auth:{getUser:async()=>({data:{user:{id:"staff-1"}},error:null})},from(table:string){const q:any={select(){return q;},eq(){return q;},contains(){return q;},is(){return q;},maybeSingle:async()=>({data:table==="leads"?{id:"lead-1",raw_fields:raw,source:"sales_preview"}:{role:"platform_staff",status:"active"},error:null}),update(){viewedWrites++;return q;}};return q;}};
 registerPublicProspectPreviewRoutes({app:{get(){},post(path:string,_limit:any,handler:any){if(path.endsWith("/viewed"))viewed=handler;}},rateLimit:()=>()=>{},supabaseAdmin:db,publicAppUrl:()=>"https://app.example"});
 const res=response();await viewed({params:{previewId:token},headers:{authorization:"Bearer valid-staff-token"}},res);
 assert.equal(res.statusCode,200);assert.equal((res as any).body.staffInspection,true);assert.equal(viewedWrites,0);
});

test("non-staff prospect opens are recorded and receive the bounded viewed expiry", async()=>{
 const token="s_"+"f".repeat(20),issued=new Date(Date.now()-1000).toISOString();let update:any;let viewed:any;
 const raw={previewShareToken:token,previewShareIssuedAt:issued,previewShareExpiresAt:new Date(Date.now()+3*86400000).toISOString()};
 const db:any={auth:{getUser:async()=>({data:{user:{id:"customer-1"}},error:null})},from(table:string){const q:any={select(){return q;},eq(){return q;},contains(){return q;},is(){return q;},maybeSingle:async()=>({data:table==="leads"?{id:"lead-1",raw_fields:raw,source:"sales_preview"}:{role:"client",status:"active"},error:null}),update(value:any){update=value;return q;}};return q;}};
 registerPublicProspectPreviewRoutes({app:{get(){},post(path:string,_limit:any,handler:any){if(path.endsWith("/viewed"))viewed=handler;}},rateLimit:()=>()=>{},supabaseAdmin:db,publicAppUrl:()=>"https://app.example"});
 const res=response();await viewed({params:{previewId:token},headers:{authorization:"Bearer valid-customer-token"}},res);
 assert.equal(res.statusCode,200);assert.equal((res as any).body.staffInspection,undefined);assert.ok(update.raw_fields.previewShareViewedAt);assert.ok(Date.parse(update.raw_fields.previewShareExpiresAt)>Date.now());
});

test("public preview CTA events are recorded with a hashed session and never trust client identity", async()=>{
  const token="s_"+ "z".repeat(20);
  const prospectId="00000000-0000-4000-8000-000000000001";
  let handler:any, rpc:any;
  const lead={id:"lead-visitor",business_id:"business-1",source:"sales_preview",raw_fields:{
    previewShareToken:token,prospectId,previewShareIssuedAt:new Date().toISOString(),
    previewShareExpiresAt:new Date(Date.now()+3*86400000).toISOString(),
  }};
  const db:any={
    from(table:string){
      const query:any={select(){return query;},eq(){return query;},contains(){return query;},
        maybeSingle:async()=>({data:table==="leads"?lead:null,error:null})};
      return query;
    },
    async rpc(name:string,args:any){rpc={name,args};return {data:{success:true,duplicate:false},error:null};},
  };
  registerPublicProspectPreviewRoutes({
    app:{get(){},post(path:string,_limit:any,callback:any){if(path.endsWith("/events"))handler=callback;}},
    rateLimit:()=>()=>undefined,
    supabaseAdmin:db,
    publicAppUrl:()=>"https://app.example",
  });
  const res=response();
  await handler({
    params:{previewId:token},
    body:{
      sessionId:"00000000-0000-4000-8000-000000000002",
      eventId:"00000000-0000-4000-8000-000000000003",
      eventType:"pricing_clicked",
      metadata:{pagePath:"/p/preview"},
      prospectId:"00000000-0000-4000-8000-000000000099",
    },
    headers:{},
  },res);
  assert.equal(res.statusCode,200);
  assert.equal(rpc.name,"record_prospect_preview_event");
  assert.equal(rpc.args.p_prospect_id,prospectId,"prospect identity comes from the signed preview record, not the request body");
  assert.equal(rpc.args.p_preview_id,"lead-visitor");
  assert.equal(rpc.args.p_event_type,"pricing_clicked");
  assert.match(rpc.args.p_session_hash,/^[a-f0-9]{64}$/);
  assert.deepEqual(rpc.args.p_metadata,{pagePath:"/p/preview"});
});

test("invalid preview CTA event IDs are rejected before database access",async()=>{
  let handler:any,calls=0;
  registerPublicProspectPreviewRoutes({
    app:{get(){},post(path:string,_limit:any,callback:any){if(path.endsWith("/events"))handler=callback;}},
    rateLimit:()=>()=>undefined,
    supabaseAdmin:{from(){calls++;throw new Error("database must not be touched");}},
    publicAppUrl:()=>"https://app.example",
  });
  const res=response();
  await handler({params:{previewId:"s_"+"x".repeat(20)},body:{sessionId:"bad",eventId:"bad",eventType:"unknown"},headers:{}},res);
  assert.equal(res.statusCode,400);
  assert.equal(calls,0);
});
