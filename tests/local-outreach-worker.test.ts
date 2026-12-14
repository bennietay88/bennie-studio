import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {salesExecutionMode,localOutreachInput,processLocalOutreach} from "../server/localOutreachQueue.js";
import {executeBulkOutreach} from "../src/lib/bulkOutreachResults.js";
import {runSalesDelivery} from "../server/salesOperations.js";

const prod={NODE_ENV:"production",APP_CONFIG_PROFILE:"production"};
function modeDb(mode:unknown,error:unknown=null){
 let calls=0;
 const db={from(table:string){assert.equal(table,"settings");calls++;const q:any={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:mode===null?null:{content:{mode}},error})};return q;}};
 return {db:db as any,calls:()=>calls};
}
test("hosted is default, explicit production local mode is respected and unreadable mode fails closed",async()=>{
 assert.equal(await salesExecutionMode(modeDb(null).db,prod),"cloud");
 assert.equal(await salesExecutionMode(modeDb("local").db,prod),"local");
 await assert.rejects(salesExecutionMode(modeDb("bad").db,prod),/SALES_EXECUTION_MODE_UNAVAILABLE/);
 await assert.rejects(salesExecutionMode(modeDb(null,{}).db,prod),/SALES_EXECUTION_MODE_UNAVAILABLE/);
 const preview=modeDb("local");
 assert.equal(await salesExecutionMode(preview.db,{...prod,VERCEL_ENV:"preview"}),"cloud");
 assert.equal(preview.calls(),0);
});
test("local worker cannot run while hosted, preview or unconfigured",async()=>{
 const fixture=modeDb("cloud");
 await assert.rejects(processLocalOutreach(fixture.db,async()=>{throw Error("MUST_NOT_SEND");},1,prod),/LOCAL_EXECUTION_NOT_ENABLED/);
 await assert.rejects(processLocalOutreach(modeDb("local").db,async()=>{throw Error("MUST_NOT_SEND");},1,{VERCEL_ENV:"preview"}),/LOCAL_EXECUTION_NOT_ENABLED/);
});
test("only bounded email request payloads, no caller-supplied delivery status or send function",()=>{
 const id="12345678-1234-4234-8234-123456789abc";
 const body={channel:"email",bodyText:"An approved message",requestId:id,actorId:id,prospectId:id,status:"sent",deliver:()=>{}};
 const input=localOutreachInput.parse(body);
 assert.equal(Object.hasOwn(input,"status"),false);assert.equal(Object.hasOwn(input,"deliver"),false);
 assert.equal(localOutreachInput.safeParse({...body,channel:"whatsapp"}).success,false);
 assert.equal(localOutreachInput.safeParse({...body,bodyText:"x".repeat(10001)}).success,false);
});
test("queued local bulk result is not a provider-submitted result",async()=>{
 const r=await executeBulkOutreach([{prospectId:"p"}],async()=>"queued-local",()=>{},()=>{});
 assert.equal(r[0].outcome.delivery,"queued-local");assert.match(r[0].outcome.remark,/no provider acceptance/i);
});
test("hosted and local approved message lanes are filtered before limit",async()=>{
 for(const scope of ["prospects","non-prospects"] as const){
  const queries:any[][]=[];
  const db={from(){const ops:any[]=[];const q:any={};for(const m of ["select","in","eq","lte","not","is","or","order","limit"])q[m]=(...args:any[])=>{ops.push([m,...args]);return q;};q.then=(resolve:any)=>{queries.push(ops);return Promise.resolve({data:[],error:null}).then(resolve);};return q;}};
  const result=await runSalesDelivery({db:db as any,scope,send:async()=>{throw Error("MUST_NOT_SEND");},limit:5});
  assert.equal(result.processed,0);assert.equal(queries.length,2);
  for(const q of queries){
   const filter=q.findIndex(x=>scope==="prospects"?x[0]==="not"&&x[1]==="prospect_id":x[0]==="or"&&x[1]==="prospect_id.is.null,lead_id.not.is.null");
   assert.ok(filter>=0&&filter<q.findIndex(x=>x[0]==="limit"));
  }
 }
});
test("local requests remain isolated and claimed once; direct sender retains existing CRM workflow",()=>{
 const sql=readFileSync("supabase/rollout/studio_local_outreach.sql","utf8");
 const queue=readFileSync("server/localOutreachQueue.ts","utf8");
 const route=readFileSync("server/salesAutomationRoutes.ts","utf8");
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.studio_local_outreach from public,anon,authenticated,service_role/);
 assert.match(sql,/unique index if not exists studio_local_outreach_active_recipient/);
 assert.match(queue,/\.eq\("status","queued"\)\.select\("\*"\)\.maybeSingle/);
 assert.match(queue,/sendDirectProspectOutreach\(db,/);
 assert.match(queue,/expectedRecipient:job\.recipient/);
 assert.match(queue,/payload:\{\},finished_at/);
 assert.match(route,/res\.status\(202\)\.json\(\{success:true,\.\.\.queued\}\)/);
});
