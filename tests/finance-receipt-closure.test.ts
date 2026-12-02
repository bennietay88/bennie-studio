import test from "node:test";
import assert from "node:assert/strict";
import { createFinanceTransactionWriter } from "../server/financeTransactionWriter.ts";
import { readFileSync } from "node:fs";
const payment={source_type:"STRIPE_PAYMENT",source_id:"cs_test_receipt",business_id:"b",currency:"usd",amount:49,transaction_type:"income"};
function mock(options:{existing?:any;lookupError?:any;insertError?:any;afterInsert?:any}={}){
 let inserts=0,reads=0,last:any;
 const db={from(table:string){
  const q:any={select(){return q;},eq(){return q;},async maybeSingle(){if(table==="finance_settings")return {data:{base_currency:"USD"},error:null};reads++;return {data:reads>1?options.afterInsert??options.existing:options.existing,error:options.lookupError||null};},async insert(row:any){inserts++;last=row;return {error:options.insertError||null};}};
  return q;
 }};
 return {db,counts:()=>({inserts,reads,last})};
}
test("canonical finance receipt writes once and keeps reviewed records untouched",async()=>{
 const state=mock();assert.deepEqual(await createFinanceTransactionWriter(state.db)(payment),{duplicate:false});
 assert.equal(state.counts().last.base_currency_amount,49);
 const existing={id:"id",business_id:"b",currency:"USD",amount:"49.00",transaction_type:"income"};
 const dup=mock({existing});assert.deepEqual(await createFinanceTransactionWriter(dup.db)(payment),{duplicate:true});assert.equal(dup.counts().inserts,0);
 const race=mock({insertError:{code:"23505"},afterInsert:existing});
 assert.deepEqual(await createFinanceTransactionWriter(race.db)(payment),{duplicate:true});
});
test("failed finance lookup or source mismatch cannot silently complete a payment",async()=>{
 await assert.rejects(createFinanceTransactionWriter(mock({lookupError:new Error("DB_DOWN")}).db)(payment),/DB_DOWN/);
 await assert.rejects(createFinanceTransactionWriter(mock({existing:{business_id:"foreign",currency:"USD",amount:49,transaction_type:"income"}}).db)(payment),/FINANCE_SOURCE_SCOPE_MISMATCH/);
 await assert.rejects(createFinanceTransactionWriter(mock({insertError:new Error("WRITE_FAILED")}).db)(payment),/WRITE_FAILED/);
});
test("legacy payment paths retain paid gating, canonical receipts and retryable event completion",()=>{
 const api=readFileSync("server/stripeWebhookRoutes.ts","utf8");const topup=readFileSync("server/stripeCreditTopups.ts","utf8");
 assert.doesNotMatch(api+topup,/\.from\("billing_history"\)/);
 assert.match(api,/type === "credits" \|\| type === "one_time_package"\) && session.payment_status !== "paid"/);
 assert.match(api,/case "checkout.session.async_payment_succeeded"[\s\S]*insertFinanceTransaction\([\s\S]*applyStripeCreditTopup\(/);
 assert.match(api,/if \(completionError\) throw completionError/);
});
