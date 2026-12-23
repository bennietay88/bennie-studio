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
 const business={id:"test",name:"Demo",status:"active",subscription_status:"active",onboarded_at:"2026-10-01",onboarding_completed:true,live:1,last_enquiry:"2026-11-29"};
 const healthy=lifecycleSnapshot(business,now);
 const risk=lifecycleSnapshot({...business,open_issues:1,overdue:1,renewal:"2026-12-22"},now);
 assert.equal(healthy.health.score-risk.health.score,30);
 const items=buildAttentionQueue({businesses:[business],tickets:[{business_id:"test",id:"open",status:"open"},{business_id:"test",id:"closed",status:"resolved"}],projects:[],approvals:[],billingEvents:[],updateRequests:[],renewalByBusiness:new Map([["test",{days:21,renewal:{minimum_term_end_date:"2026-12-22"}}]])});
 assert.ok(items.some(x=>x.id==="support-open"));
 assert.ok(items.some(x=>x.id==="renewal-test"));
 assert.ok(!items.some(x=>x.id==="support-closed"));
});
