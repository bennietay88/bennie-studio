import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {studioDay,responseTaskId,recoverStudioEnquiries,recordStudioMonetisationDay,studioResearchQueue,studioMonetisationSnapshot} from "../server/studioMonetisation";
import {articleIdentity,studioArticleInput,parseStudioArticle} from "../server/studioArticleDraft";
import {studioQuoteEconomics,STUDIO_OFFER_LADDER,studioPartnerBrief} from "../src/lib/studioMonetisationPlanning";
import {STUDIO_NURTURE_ID,STUDIO_NURTURE_NAME,isStudioNurture,STUDIO_NURTURE_STEPS} from "../src/lib/studioNurture";

const now=new Date("2026-12-14T16:01:00Z");
test("daily snapshots use the Malaysia day, skip partial results and preserve the first complete record",async()=>{
 assert.equal(studioDay(now),"2026-12-15");
 const calls:any[]=[];
 const db={from(table:string){const q:any={};for(const method of ["upsert","select","maybeSingle"])q[method]=(...args:any[])=>{calls.push([table,method,...args]);return q;};q.then=(resolve:any)=>Promise.resolve({data:{day:"2026-12-15"},error:null}).then(resolve);return q;}};
 const base={day:"2026-12-15",generatedAt:now.toISOString(),since:now.toISOString(),counts:{pageViews:4}};
 assert.deepEqual(await recordStudioMonetisationDay(db,{...base,partial:true} as any),{status:"partial_not_saved"});assert.equal(calls.length,0);
 assert.deepEqual(await recordStudioMonetisationDay(db,{...base,partial:false} as any),{status:"recorded"});
 assert.deepEqual(calls[0],["studio_monetisation_daily","upsert",{day:base.day,generated_at:base.generatedAt,counts:base.counts},{onConflict:"day",ignoreDuplicates:true}]);
});
test("recovery creates internal tasks only for saved platform enquiries with no task, respecting dismissed/completed tasks",async()=>{
 const calls:any[]=[];
 const leads=[{id:"p1",next_follow_up_at:null},{id:"p2",next_follow_up_at:null},{id:"p3",next_follow_up_at:null}];
 const db={from(table:string){
  const ops:any[]=[];const q:any={};for(const m of ["select","is","eq","in","order","range","limit","upsert","maybeSingle"])q[m]=(...args:any[])=>{ops.push([m,...args]);return q;};
  q.then=(resolve:any)=>{calls.push({table,ops});let r:any;
   if(ops.some(o=>o[0]==="upsert"))r={data:{id:"new"},error:null};
   else if(table==="leads")r=ops.some(o=>o[0]==="maybeSingle")?{data:{id:"p3"},error:null}:{count:3,data:leads,error:null};
   else r=ops.some(o=>o[0]==="limit")?{data:[],error:null}:{count:2,data:[{id:"t1",lead_id:"p1"},{id:"t2",lead_id:"p2"}],error:null};
   return Promise.resolve(r).then(resolve);
  };return q;
 }};
 const r=await recoverStudioEnquiries(db,now);assert.deepEqual(r,{unanswered:3,missing:1,created:1,skipped:0,failed:0,remaining:0});
 assert.ok(calls.filter(c=>c.table==="leads").every(c=>c.ops.some((o:any[])=>o[0]==="is"&&o[1]==="business_id"&&o[2]===null)));
 const write=calls.filter(c=>c.ops.some((o:any[])=>o[0]==="upsert"));assert.equal(write.length,1);assert.equal(write[0].table,"sales_tasks");
 const task=write[0].ops.find((o:any[])=>o[0]==="upsert")[1];assert.equal(task.lead_id,"p3");assert.equal(task.id,responseTaskId("p3"));assert.equal(task.status,"open");
 assert.equal(responseTaskId("p3"),responseTaskId("p3"));
});
test("prospect research queue is bounded and excludes deleted/archived without exporting contact data",async()=>{
 const calls:any[]=[];const q:any={};for(const m of ["select","is","or","order","limit"])q[m]=(...args:any[])=>{calls.push([m,...args]);return q;};
 q.then=(resolve:any)=>Promise.resolve({data:[],error:null}).then(resolve);
 await studioResearchQueue({from(table:string){assert.equal(table,"prospects");return q;}});
 assert.ok(calls.some(o=>o[0]==="limit"&&o[1]===25));assert.ok(calls.some(o=>o[0]==="is"&&o[1]==="deleted_at"));assert.ok(calls.some(o=>o[0]==="is"&&o[1]==="archived_at"));
 assert.ok(!calls.find(o=>o[0]==="select")[1].includes("contact_email"));
});
test("article input requires reviewed HTTPS sources and paid generation confirmation; parser enforces 1000–1500 word body",()=>{
 const input={title:"Website redesign planning for service businesses",audience:"Business owners",sources:[{url:"https://example.com/a",fact:"A factual source excerpt."},{url:"https://example.com/b",fact:"Another reviewed source fact."}],confirm:true};
 assert.equal(studioArticleInput.safeParse(input).success,true);
 assert.equal(studioArticleInput.safeParse({...input,confirm:false}).success,false);
 assert.equal(studioArticleInput.safeParse({...input,sources:[{url:"http://example.com",fact:"A factual source excerpt."},input.sources[1]]}).success,false);
 assert.throws(()=>parseStudioArticle(JSON.stringify({excerpt:"A sufficient introduction to the article.",content:"## Heading\nShort draft"})));
 const parsed=parseStudioArticle(JSON.stringify({excerpt:"A sufficient introduction to the article.",content:"## Heading\n"+"useful ".repeat(1100)}));assert.equal(parsed.words,1101);
 assert.throws(()=>parseStudioArticle(JSON.stringify({excerpt:"A sufficient introduction to the article.",content:"## Heading\n"+"useful ".repeat(1600)})));
 assert.equal(articleIdentity(input.title).id,articleIdentity(input.title).id);
});
test("quote economics separates contribution and deposits without changing approved price catalogue",()=>{
 const p=studioQuoteEconomics({price:5800,directCost:500,hours:20,hourlyCost:70,fees:200,depositPercent:50});
 assert.equal(p.cost,2100);assert.equal(p.contribution,3700);assert.equal(p.deposit,2900);assert.equal(p.reviewRequired,false);
 assert.equal(studioQuoteEconomics({price:100,directCost:200,hours:0,hourlyCost:0,fees:0,depositPercent:50}).reviewRequired,true);
 assert.throws(()=>studioQuoteEconomics({price:0,directCost:0,hours:0,hourlyCost:0,fees:0,depositPercent:0}));
 assert.ok(STUDIO_OFFER_LADDER.some(o=>o.name==="Brand Website"&&o.price==="From RM3,800"));
 assert.match(studioPartnerBrief("Agency"),/No automated invitation or payout/);
});
test("Studio nurture cannot evade identity guard by changing its label or settings; all sequence steps are individually approved",()=>{
 assert.equal(isStudioNurture({id:STUDIO_NURTURE_ID,name:"changed"}),true);
 assert.equal(isStudioNurture({name:STUDIO_NURTURE_NAME}),true);
 assert.equal(isStudioNurture({settings:{studioPermissionNurture:true}}),true);
 assert.equal(isStudioNurture({name:"ordinary"}),false);
 assert.deepEqual(STUDIO_NURTURE_STEPS.map(x=>x.delayHours),[0,72,96]);
 const routes=readFileSync("server/salesAutomationRoutes.ts","utf8"),delivery=readFileSync("server/salesOperations.ts","utf8"),sql=readFileSync("supabase/rollout/studio_monetisation_history.sql","utf8");
 assert.match(routes,/entity\.business_id!==null\|\|salesEmailPermissionBlockReason/);
 assert.match(routes,/step\.requires_approval!==true\|\|step\.stop_on_reply!==true/);
 assert.match(delivery,/normalizeSalesEmail\(contact\.email\)!==email\|\|candidate\.status!=="approved"\|\|salesEmailPermissionBlockReason/);
 assert.ok(sql.includes(STUDIO_NURTURE_ID)&&sql.includes("'draft',true"));
});
test("commercial actions are super-admin only with distinct quota gates and explicit confirmation",()=>{
 const routes=readFileSync("server/studioMonetisationRoutes.ts","utf8"),auth=readFileSync("server/adminRevenueHealthRoutes.ts","utf8"),abuse=readFileSync("server/sharedAbuseProtection.ts","utf8");
 assert.ok(routes.includes("[authenticate,superAdminOnly,rateLimit"));
 assert.ok(routes.includes('gate("article",1,3600000)'));
 assert.ok(routes.includes('gate("discovery",2,3600000)'));
 assert.ok(routes.includes("confirmation.safeParse"));
 assert.ok(auth.includes("registerStudioMonetisationRoutes({app,authenticate,superAdminOnly"));
 assert.ok(abuse.includes("studio-monetisation-"));
});

test("approved affiliate metrics include active partners without mixing tenant records",async()=>{
 const calls:any[]=[];
 const db={from(table:string){const ops:any[]=[];const q:any={};for(const m of ["select","is","eq","in","gte","lte","not"])q[m]=(...args:any[])=>{ops.push([m,...args]);return q;};q.then=(resolve:any)=>{calls.push({table,ops});return Promise.resolve({count:1,error:null}).then(resolve);};return q;}};
 const snapshot=await studioMonetisationSnapshot(db,now);
 assert.equal(snapshot.counts.platformApprovedAffiliates,1);
 const approved=calls.find(c=>c.table==="affiliates"&&c.ops.some((o:any[])=>o[0]==="in"&&o[1]==="status"));
 assert.ok(approved);
 assert.deepEqual(approved.ops.find((o:any[])=>o[0]==="in"),["in","status",["active","approved"]]);
 assert.ok(approved.ops.some((o:any[])=>o[0]==="is"&&o[1]==="business_id"&&o[2]===null));
});
