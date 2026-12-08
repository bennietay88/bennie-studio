import test from "node:test";
import assert from "node:assert/strict";
import { inventoryRows,isManagedRuntimeKey,validEmailConfig } from "../server/environmentManager.js";
test("inventory reports presence without exposing secret values or arbitrary environment keys",()=>{
  const rows=inventoryRows({STRIPE_SECRET_KEY:"fake-private-value",UNRELATED:"hidden"});
  assert.equal(rows.find(r=>r.key==="STRIPE_SECRET_KEY")?.configured,true);
  assert.equal(rows.find(r=>r.key==="STRIPE_SECRET_KEY")?.secret,true);
  assert.equal(JSON.stringify(rows).includes("fake-private-value"),false);
  assert.equal(rows.some(r=>r.key==="UNRELATED"),false);
});
test("only explicitly wired runtime settings can be edited",()=>{
  assert.equal(isManagedRuntimeKey("SALES_REPLY_TO"),true);
  assert.equal(isManagedRuntimeKey("RESEND_FROM_EMAIL"),true);
  assert.equal(isManagedRuntimeKey("STRIPE_SECRET_KEY"),false);
  assert.equal(validEmailConfig("reply@example.com"),true);
  assert.equal(validEmailConfig("bad\n@example.com"),false);
});

test("inventory lists both AI keys and distinguishes Vault from deployment presence",()=>{
  const rows=inventoryRows({OPENAI_API_KEY:"fake-fallback-value"},{},["DEEPSEEK_API_KEY"]);
  assert.deepEqual(rows.find(r=>r.key==="DEEPSEEK_API_KEY"),{key:"DEEPSEEK_API_KEY",type:"vault",secret:true,configured:false,managed:true});
  assert.equal(rows.find(r=>r.key==="OPENAI_API_KEY")?.configured,true);
  assert.equal(rows.find(r=>r.key==="OPENAI_API_KEY")?.managed,false);
  assert.equal(JSON.stringify(rows).includes("fake-fallback-value"),false);
});
