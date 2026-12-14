import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeLocalRecords} from "../src/lib/localOutreachRecords.js";

test("navigating from follow-up records to inbox cannot dereference a missing latestReply",()=>{
 const tasks=[{id:"t1",prospect_id:"p1",title:"Follow up",task_type:"follow_up",status:"open",due_at:"2026-12-15T00:00:00Z"}];
 assert.equal(normalizeLocalRecords("followups",tasks).length,1);
 assert.deepEqual(normalizeLocalRecords("inbox",tasks),[]);
 const messages=[{id:"m1",prospect_id:"p1",subject:"Hello",status:"sent",delivery_state:"delivery_unconfirmed"}];
 assert.equal(normalizeLocalRecords("history",messages).length,1);
 assert.deepEqual(normalizeLocalRecords("inbox",messages),[]);
 assert.deepEqual(normalizeLocalRecords("followups",messages),[]);
});
test("inbox tolerates deleted prospect records, null replies and non-text fields",()=>{
 const rows=normalizeLocalRecords("inbox",[
  null,{}, {latestReply:null},{latestReply:{id:"r1",prospect_id:"p1",body_text:{unexpected:true},preview:"Safe preview"},prospect:null},
  {latestReply:{id:"r2",classification:"manual_review",body_text:"Hello"},prospect:{id:"p2",name:"Example"}}
 ]);
 assert.equal(rows.length,2);
 assert.deepEqual(rows[0],{id:"r1",prospectId:"p1",title:"Prospect",detail:"Reply",body:"Safe preview",error:""});
 assert.equal(rows[1].title,"Example");assert.equal(rows[1].body,"Hello");
});
test("invalid CRM responses become recoverable panel errors",()=>{
 assert.throws(()=>normalizeLocalRecords("inbox",{conversations:[]}),/Unexpected CRM response/);
 assert.deepEqual(normalizeLocalRecords("inbox",[]),[]);
 const history=normalizeLocalRecords("history",[{id:"m1",status:"failed",subject:"Example",error:{unexpected:true}}]);
 assert.equal(history[0].error,"");
});
test("tab-specific React keys reset old state and late responses cannot replace current records",()=>{
 const ui=readFileSync("src/localOutreachMain.tsx","utf8");
 for(const kind of ["followups","inbox","history"])assert.ok(ui.includes('<RecordList key="'+kind+'" kind="'+kind+'"/>'));
 assert.match(ui,/const current=\+\+generation\.current/);
 assert.match(ui,/if\(current===generation\.current\)setRows\(records\)/);
 assert.match(ui,/return\(\)=>\{generation\.current\+\+;\}/);
 assert.doesNotMatch(ui,/r\.latestReply\./);
});
