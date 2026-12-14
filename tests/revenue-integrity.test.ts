import assert from "node:assert/strict";
import test from "node:test";
import {completeRevenueRows,exactRevenueCount,missingResponseLeads,replyReviewCounts} from "../server/revenueIntegrity";

function scan(rows:any[],cap=137,overrideCount?:number){
 const reads:any[]=[];
 const build=(count:boolean)=>({order(key:string,opts:any){assert.equal(key,"id");assert.equal(opts.ascending,true);return this;},async range(from:number,to:number){reads.push({count,from,to});return {error:null,count:count?(overrideCount??rows.length):null,data:rows.slice(from,Math.min(to+1,from+cap))}}});
 return {build,reads};
}
test("complete reporting reads past a server page cap and never substitutes truncated totals",async()=>{
 const rows=Array.from({length:3118},(_,i)=>({id:String(i).padStart(6,"0")}));
 const s=scan(rows);
 const result=await completeRevenueRows(s.build);
 assert.equal(result.data.length,3118);
 assert.deepEqual(result.data,rows);
 assert.equal(s.reads.filter(r=>r.count).length,1);
 assert.equal(s.reads[1].from,137);
});
test("missing or drifting counts and duplicate rows fail closed",async()=>{
 await assert.rejects(completeRevenueRows(scan([{id:"a"}],137,2).build),/SCAN_CHANGED/);
 await assert.rejects(completeRevenueRows(scan([{id:"a"},{id:"a"}]).build),/SCAN_CHANGED/);
 await assert.rejects(completeRevenueRows(scan([{id:"a"}],137,25001).build),/COUNT_UNAVAILABLE_OR_LIMIT/);
 await assert.rejects(exactRevenueCount(Promise.resolve({count:null,error:null})),/COUNT_UNAVAILABLE/);
 assert.equal(await exactRevenueCount(Promise.resolve({count:0,error:null})),0);
});
test("response task repair agrees with the headline across old, new and responded enquiries",()=>{
 const leads=[{id:"old",status:"new",created_at:"2025-01-01"},{id:"recent",status:"new"},{id:"covered",status:"new"},{id:"answered",status:"new",first_response_at:"2026-12-01"},{id:"won",status:"won"}];
 const tasks=[{lead_id:"old",status:"open",task_type:"other"},{lead_id:"recent",status:"dismissed",task_type:"new_lead_response"},{lead_id:"covered",status:"completed",task_type:"new_lead_response"}];
 assert.deepEqual(missingResponseLeads(leads,tasks).map(l=>l.id),["old","recent"]);
});
test("unclassified reply records are not represented as verified human prospects",()=>{
 const messages=[...["unknown","manual_review",null,"automatic_reply","delivery_notification","interested"].map(classification=>({direction:"inbound",classification})),{direction:"outbound",classification:"unknown"}];
 assert.deepEqual(replyReviewCounts(messages),{recordedInboundReplies:4,automaticInboundReplies:2,unclassifiedInboundReplies:3});
});
