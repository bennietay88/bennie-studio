import test from "node:test";
import assert from "node:assert/strict";
import {requireWorkflowPermission} from "../server/automationBoundary.js";
import {lifecycleSnapshot} from "../server/customerLifecycle.js";
import {buildAttentionQueue} from "../src/components/SuperAdmin/buildAttentionQueue.js";
test("workflow execution rechecks mode and denies missing or unknown permissions",async()=>{
 let mode="full";
 const db={from(){return this},select(){return this},eq(){return this},single:async()=>({data:{automation_mode:mode}})};
 await requireWorkflowPermission(db,"customer","send_email");
 await assert.rejects(requireWorkflowPermission(db,"customer","publish"));
 mode="assisted";
 await requireWorkflowPermission(db,"customer","add_tag");
 await assert.rejects(requireWorkflowPermission(db,"customer","notify_team"));
 for(mode of ["off","invalid",""]){
  await assert.rejects(requireWorkflowPermission(db,"customer","add_tag"));
  await assert.rejects(requireWorkflowPermission(db,"customer","send_email"));
 }
});
test("support, overdue approvals and an attributed renewal change customer health and queue",()=>{
 const now=new Date("2026-12-01T12:00:00Z");
 const business={id:"test",name:"Demo",status:"active",subscription_status:"active",onboarded_at:"2026-10-01",onboarding_completed:true,live:1,customer_message_at:"2026-11-29"};
 const healthy=lifecycleSnapshot(business,now);
 const risk=lifecycleSnapshot({...business,open_issues:1,overdue:1,renewal:"2026-12-22"},now);
 assert.equal(healthy.health.score-risk.health.score,30);
 const items=buildAttentionQueue({businesses:[business],tickets:[{business_id:"test",id:"open",status:"open"},{business_id:"test",id:"closed",status:"resolved"}],projects:[],approvals:[],billingEvents:[],updateRequests:[],renewalByBusiness:new Map([["test",{days:21,renewal:{minimum_term_end_date:"2026-12-22"}}]])});
 assert.ok(items.some(x=>x.id==="support-open"));
 assert.ok(items.some(x=>x.id==="renewal-test"));
 assert.ok(!items.some(x=>x.id==="support-closed"));
});
test("visitor enquiries do not count as customer evidence and priorities have a next step",()=>{
 const now=new Date("2026-12-01T12:00:00Z");
 const record={last_enquiry:"2026-12-01",latest_response:"2026-12-01",subscription_status:"active",status:"active",live:1,onboarded_at:"2026-09-09"};
 const inactive=lifecycleSnapshot(record,now);
 assert.equal(inactive.engagement,null);
 assert.equal(inactive.priority.owner,"Retention");
 const verified=lifecycleSnapshot({...record,approved_or_revised_at:"2026-11-26"},now);
 assert.equal(verified.health.score,inactive.health.score+5);
 assert.equal(verified.engagement?.source,"Customer approval response");
 const late=lifecycleSnapshot({...record,overdue:1},now);
 assert.equal(late.priority.urgent,true);
 assert.match(late.health.recommendedAction,/overdue approval/);
});

import {runFunnelAutomations} from "../server/funnelAutomation.js";
test("executing workflow actions checks Off, Assisted, Full and cross-business leads before side effects",async()=>{
 for(const [mode,owner,expectedWrites,expectedMail] of [
   ["off","a",0,0],["assisted","a",1,0],["full","a",1,1],["full","b",0,0]
 ] as const){
   const tables:Record<string,any[]>={
    businesses:[{id:"a",automation_mode:mode}],
    leads:[{id:"lead",business_id:owner,email:"person@example.test"}],
    funnel_workflows:[{id:"wf",status:"active",business_id:"a",funnel_id:"f"}],
    funnel_workflow_nodes:["trigger","update_lead_status","send_email"].map((action_type,i)=>({id:String(i),node_kind:i?"action":"trigger",action_type,workflow_id:"wf"})),
    funnel_workflow_connections:["0","1"].map((id,i)=>({workflow_id:"wf",source_node_id:id,target_node_id:String(i+1),branch_key:"next"})),
    funnel_workflow_events:[],funnel_workflow_runs:[]
   };
   let writes=0,mail=0;
   const db={from(table:string){
     let rows=tables[table],change:any;
     const q:any={select:()=>q,eq:(key:string,v:any)=>{rows=rows.filter(r=>r[key]===v);return q;},
       in:(key:string,values:string[])=>{rows=rows.filter(r=>values.includes(r[key]));return q;},limit:()=>q,
       maybeSingle:async()=>({data:rows[0]}),single:async()=>({data:rows[0]}),
       insert:(v:any)=>{const r={id:"run",...v};tables[table].push(r);rows=[r];return q;},
       update:(v:any)=>{change=v;return q;},
       then:(resolve:any)=>{if(change&&table==="leads")writes+=rows.length;resolve({data:rows});}};
     return q;
   }};
   await runFunnelAutomations({db,businessId:"a",funnelId:"f",leadId:"lead",context:{email:"person@example.test"},triggerEvent:"trigger" as any,sendEmail:async()=>{mail++;}});
   assert.deepEqual([writes,mail],[expectedWrites,expectedMail],mode+" tenant "+owner);
 }
});
