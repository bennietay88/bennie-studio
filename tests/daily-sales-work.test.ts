import test from "node:test";
import assert from "node:assert/strict";
import {rankSalesWork,DAILY_ROUTINES,type SalesWorkItem} from "../src/lib/dailySalesWork";
import {studioDailySalesQueue,recordDailySalesOutcome,dailyOutcomeSchema} from "../server/studioDailySalesWork";
import {readFileSync} from "node:fs";
const now=new Date("2026-12-14T16:01:00Z");
const makeDb=(failHistory=false)=>{
 const calls:any[]=[];
 const fixtures:any={leads:[{id:"l1",name:"Enquiry",created_at:"2026-12-14T00:00:00Z"}],sales_call_bookings:[],proposals:[{id:"p1",title:"Accepted quote",status:"Accepted",config:{},created_at:"2026-12-14T01:00:00Z"},{id:"p2",title:"Paid quote",status:"Accepted",config:{payment:{paidAt:"2026-12-14",stripeSessionId:"fixture"}},created_at:"2026-12-14T01:00:00Z"}],sales_tasks:[{id:"t1",lead_id:"l1",title:"Respond",due_at:"2026-12-14T00:00:00Z"},{id:"t2",title:"Review warm lead",due_at:"2026-12-14T00:00:00Z"}],sales_messages:[],studio_daily_work_log:[]};
 const db={from(table:string){const ops:any[]=[];const q:any={};for(const m of ["select","is","eq","lt","lte","in","order","limit","insert","single"])q[m]=(...args:any[])=>{ops.push([m,...args]);return q;};
 q.then=(resolve:any)=>{calls.push({table,ops});const insert=ops.find(o=>o[0]==="insert");const r=failHistory&&table==="studio_daily_work_log"?{data:null,error:{message:"unavailable"}}:insert?{data:insert[1],error:null}:{data:fixtures[table]||[],count:(fixtures[table]||[]).length,error:null};return Promise.resolve(r).then(resolve);};return q;}};
 return {db,calls};
};
test("real inbound and accepted proposals rank ahead of routine work; deduplicate linked tasks; no paid proposal mislabel",async()=>{
 const {db,calls}=makeDb(),q=await studioDailySalesQueue(db,now);
 assert.equal(q.day,"2026-12-15");
 assert.deepEqual(q.items.slice(0,3).map(r=>r.key),["lead:l1","proposal:p1","task:t2"]);
 assert.ok(!q.items.some(r=>r.key==="task:t1"||r.key==="proposal:p2"));
 assert.equal(q.items[0].href,"/admin/inbound_leads?lead=l1");
 assert.ok(calls.find(c=>c.table==="leads").ops.some((o:any[])=>o[0]==="is"&&o[1]==="business_id"&&o[2]===null));
 assert.ok(calls.find(c=>c.table==="sales_tasks").ops.some((o:any[])=>o[0]==="eq"&&o[1]==="priority"&&o[2]==="high"));
});
test("daily note completion is limited to routines; real CRM stays actionable",async()=>{
 const {db,calls}=makeDb();
 const input={day:"2026-12-15",key:"lead:l1",outcome:"completed" as const,note:"Reviewed actual enquiry details"};
 await assert.rejects(recordDailySalesOutcome(db,"actor",input,now),/COMPLETE_IN_SOURCE/);
 await assert.rejects(recordDailySalesOutcome(db,"actor",{...input,day:"2026-12-14"},now),/DAY_CHANGED/);
 await recordDailySalesOutcome(db,"actor",{...input,key:"qualify"},now);
 assert.equal(calls.filter(c=>c.ops.some((o:any[])=>o[0]==="insert")).length,1);
 assert.equal(dailyOutcomeSchema.safeParse({...input,note:"short"}).success,false);
 const row:SalesWorkItem={...DAILY_ROUTINES[0],key:"lead:l1",kind:"crm",priority:0};
 const ranked=rankSalesWork([row,DAILY_ROUTINES[0]],[{action_key:"lead:l1",outcome:"completed",note:"Old record",recorded_at:now.toISOString()},{action_key:"qualify",outcome:"completed",note:"Actual reviewed five",recorded_at:now.toISOString()}]);
 assert.equal(ranked[0].finished,false);assert.equal(ranked[1].finished,true);
});
test("unavailable sources are explicit, and missing history blocks work-log mutations",async()=>{
 const {db}=makeDb(true);const q=await studioDailySalesQueue(db,now);
 assert.ok(q.unavailable.includes("history"));assert.equal(q.historyAvailable,false);
 await assert.rejects(recordDailySalesOutcome(db,"actor",{day:q.day,key:"qualify",outcome:"blocked",note:"Evidence is unavailable"},now),/HISTORY_UNAVAILABLE/);
});
test("daily work is owner-gated, first in daily operations, and uses existing task completion API",()=>{
 const routes=readFileSync("server/studioMonetisationRoutes.ts","utf8"),ui=readFileSync("src/components/SuperAdmin/DailySalesWork.tsx","utf8"),daily=readFileSync("src/components/SuperAdmin/DailyOperations.tsx","utf8");
 assert.ok(routes.includes('...gate("daily-read",30)')&&routes.includes('...gate("daily-outcome",30)'));
 assert.ok(ui.includes('profile?.role!=="super_admin"')&&ui.includes('/api/admin/sales-tasks/'));
 assert.ok(daily.includes("<DailySalesWork/>"));
});
