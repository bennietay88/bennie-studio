import test from "node:test";
import assert from "node:assert/strict";
import {studioGrowthSnapshot,refreshStudioProspectScores} from "../server/studioGrowth";
import {studioEditorialPlan,studioDiscoveryBrief,studioAudienceDraft} from "../src/lib/studioGrowthPlanning";
import {readFileSync} from "node:fs";
const now=new Date("2026-12-14T12:00:00.000Z");
function fakeDb(){
 const calls:any[]=[];
 const db={from(table:string){
  const ops:any[]=[];const q:any={};
  for(const k of ["select","is","eq","in","gte","lte","not","or","order","limit","update","maybeSingle"])q[k]=(...args:any[])=>{ops.push([k,...args]);return q;};
  q.then=(resolve:any)=>{calls.push({table,ops}); const update=ops.some(x=>x[0]==="update");const head=ops.some(x=>x[0]==="select"&&x[2]?.head===true);return Promise.resolve(head?(table==="tracking_events"?{error:{code:"test"}}:{count:3,error:null}):update?{data:{id:"p1"},error:null}:{data:[{id:"p1",updated_at:"2026-12-01T00:00:00Z",website_verified_at:"2026-12-10T00:00:00Z",qualification_evidence:{}}],error:null}).then(resolve);};
  return q;
 }};
 return {db,calls};
}
test("growth snapshot scopes platform traffic and opt-in records and preserves unavailable metrics",async()=>{
 const {db,calls}=fakeDb();const s=await studioGrowthSnapshot(db,now);
 assert.equal(s.counts.pageViews,3);assert.equal(s.counts.trackingEvents,null);assert.equal(s.partial,true);
 for(const q of calls.filter(x=>["page_views","tracking_events","leads"].includes(x.table)))assert.ok(q.ops.some((o:any[])=>o[0]==="is"&&o[1]==="business_id"&&o[2]===null));
 const opt=calls.find(x=>x.table==="leads"&&x.ops.some((o:any[])=>o[1]==="marketing_consent"));
 assert.ok(opt.ops.some((o:any[])=>o[0]==="not"&&o[1]==="consent_timestamp"));
 assert.equal(s.since,"2026-11-14T12:00:00.000Z");
});
test("daily scoring is bounded, active-only and optimistic; no evidence or consent writes",async()=>{
 const {db,calls}=fakeDb();const r=await refreshStudioProspectScores(db,now);
 assert.deepEqual(r,{reviewed:1,updated:1,skipped:0,failed:0});
 const select=calls[0];assert.ok(select.ops.some((o:any[])=>o[0]==="limit"&&o[1]===50));assert.ok(select.ops.some((o:any[])=>o[0]==="not"&&o[1]==="website_verified_at"));
 const update=calls[1];assert.ok(update.ops.some((o:any[])=>o[0]==="eq"&&o[1]==="updated_at"&&o[2]==="2026-12-01T00:00:00Z"));
 const values=update.ops.find((o:any[])=>o[0]==="update")[1];
 assert.equal(values.qualification_category,"tier_c");
 for(const key of ["marketing_consent","consent_timestamp","qualification_evidence","website_verified_at","contact_eligibility_reviewed_at"])assert.ok(!(key in values));
});
test("editorial and nurturing tools create labelled drafts, not verified search volume or send permission",()=>{
 const items=studioEditorialPlan(now);assert.equal(items.length,7);assert.equal(items[0].date,"2026-12-14");assert.equal(new Set(items.map(x=>x.topic)).size,7);
 assert.match(studioDiscoveryBrief("Contractors","UK"),/Do not infer purchase intent/);
 assert.throws(()=>studioDiscoveryBrief("","UK"));
 assert.match(studioAudienceDraft("Checklist"),/not an active workflow/);
 assert.match(studioAudienceDraft("Checklist"),/suppression/);
});
test("admin reporting and score refresh are protected and cron reuses existing authenticated worker",()=>{
 const routes=readFileSync("server/adminRevenueHealthRoutes.ts","utf8"),cron=readFileSync("server/salesAutomationRoutes.ts","utf8");
 assert.match(routes,/app\.get\("\/api\/admin\/growth\/snapshot",authenticate,superAdminOnly/);
 assert.match(routes,/app\.post\("\/api\/admin\/growth\/refresh-scores",authenticate,superAdminOnly/);
 assert.match(routes,/req\.body\?\.confirm!==true/);
 assert.ok(cron.indexOf('app.get("/api/cron/sales-automation"')<cron.indexOf("await refreshStudioProspectScores(supabaseAdmin)"));
});
