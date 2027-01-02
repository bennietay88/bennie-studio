import test from "node:test";
import assert from "node:assert/strict";
import {BulkSendError,executeBulkOutreach,bulkResultsCsv} from "../src/lib/bulkOutreachResults.js";
const rows=["a","b","c","d"].map(prospectId=>({prospectId}));
test("recipient rejection is isolated but an upstream 503 blocks the rest of the batch",async()=>{
  const attempted:string[]=[];
  const result=await executeBulkOutreach(rows,async row=>{
    attempted.push(row.prospectId);
    if(row.prospectId==="a")throw new BulkSendError("Recipient rejected",502,"EMAIL_RECIPIENT_REJECTED");
    if(row.prospectId==="b")throw new BulkSendError("Temporary outage",503);
  },()=>{},()=>{});
  assert.deepEqual(attempted,["a","b"]);
  assert.deepEqual(result.map(x=>x.outcome.delivery),["failed","failed","skipped","skipped"]);
  assert.match(result[0].outcome.remark,/recipient address/);
  assert.match(result[3].outcome.remark,/Not attempted/);
});
test("provider quota and auth blocks finalize remaining rows without sending",async()=>{
  for(const error of [new BulkSendError("Limit",429,"EMAIL_RATE_LIMITED"),new BulkSendError("Unauthorized",401),new BulkSendError("Key rejected",503,"RESEND_AUTH_REJECTED")]){
    const attempted:string[]=[];
    const result=await executeBulkOutreach(rows,async row=>{attempted.push(row.prospectId);throw error;},()=>{},()=>{});
    assert.deepEqual(attempted,["a"]);
    assert.deepEqual(result.map(x=>x.outcome.delivery),["failed","skipped","skipped","skipped"]);
    assert.match(result[3].outcome.remark,/Not attempted/);
  }
});
test("network uncertainty blocks subsequent sends until the batch is reconciled",async()=>{
  const attempted:string[]=[];
  const result=await executeBulkOutreach(rows,async row=>{attempted.push(row.prospectId);throw TypeError("network");},()=>{},()=>{});
  assert.deepEqual(attempted,["a"]);
  assert.deepEqual(result.map(x=>x.outcome.delivery),["failed","skipped","skipped","skipped"]);
  assert.match(result[0].outcome.remark,/uncertain/);
});
test("CSV includes remarks and protects formula cells",()=>{
  const csv=bulkResultsCsv([{prospectId:"a",name:"=1+1",email:"example@example.invalid",requestId:"id",delivery:"failed",remark:"Rejected, verify address"}]);
  assert.match(csv,/Remarks/);assert.match(csv,/'=1\+1/);assert.match(csv,/Rejected, verify address/);
});
