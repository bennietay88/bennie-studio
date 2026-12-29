import assert from "node:assert/strict";
import test from "node:test";
import {defaults, nextRateState, validRates} from "../src/lib/serviceRates";
import {executeOwnerOperationsJob} from "../server/ownerOperationsRoutes";

test("the full USD quote book matches the approved rates",()=>{
  assert.deepEqual(Object.values(defaults).map(r=>r.usd),[59,199,249,79,79,99,99,350,250,150,499,499,750,1200,2000,2500,5000,2500,49,99,199]);
  assert.ok(validRates(defaults));
});
test("invalid amounts, ranges, incomplete books and extra keys cannot be saved",()=>{
  for(const usd of [0,NaN,Infinity,-1,2.001,"3",null,10000001]){
    assert.throws(()=>nextRateState(null,"draft",{...defaults,"small-fix":{usd,myr:null,max:null}}));
  }
  assert.equal(validRates({...defaults,"small-fix":{usd:59,myr:50,max:40}}),false);
  assert.equal(validRates({...defaults,unexpected:true}),false);
  assert.equal(validRates({}),false);
});
test("drafts do not leak and publishing can only promote the saved book",()=>{
  const next=structuredClone(defaults);
  next["small-fix"].usd=65;
  next["small-fix"].myr=180;
  const draft=nextRateState(null,"draft",next);
  assert.deepEqual(draft.live,defaults);
  const published=nextRateState(draft,"published",defaults);
  assert.deepEqual(published.live,next);
  assert.equal(published.draft,null);
  assert.throws(()=>nextRateState(published,"published",next));
  assert.deepEqual(nextRateState(published,"draft",defaults).live,next);
});

test("managed publishing rejects stale approvals and Stripe mismatches before writing",async()=>{
 const id="10000000-0000-4000-8000-000000000001";
 const draft={id,status:"approved",revision:3,record_key:id,data:{marketPriceId:id,baseUpdatedAt:"now",
   changes:{recurringMonthlyPrice:59,recurringStripeMonthlyPriceId:"price_month",recurringSetupFee:99,recurringStripeSetupPriceId:"price_setup"}}};
 const job={job_type:"apply_studio_price",payload:{priceDraftRecordId:id,priceRevision:3}};
 const writes:any[]=[];
 const db={from:(table:string)=>({
   eq(){return this;},select(){return this;},
   maybeSingle(){return {data:table==="owner_workspace_records"?draft:{currency:"USD",updated_at:"now"}};},
   update(p:any){writes.push([table,p]);return this;},single(){return {data:{id}};},insert(){return {};}
 })};
 const monthly={unit_amount:5900,currency:"usd",active:true,recurring:{interval:"month",interval_count:1}};
 const setup={unit_amount:9900,currency:"usd",active:true,recurring:null};
 const run=(m:any,s:any)=>executeOwnerOperationsJob(db,job,async()=>({prices:{retrieve:async(key:string)=>key==="price_month"?m:s}}));
 job.payload.priceRevision=2;
 await assert.rejects(run(monthly,setup),/SUPERSEDED/);
 job.payload.priceRevision=3;
 draft.data.baseUpdatedAt="old";
 await assert.rejects(run(monthly,setup),/REFRESH_REQUIRED/);
 draft.data.baseUpdatedAt="now";
 for(const patch of [{active:false},{unit_amount:5901},{currency:"myr"},{recurring:{interval:"month",interval_count:3}},{recurring:null}]){
   await assert.rejects(run({...monthly,...patch},setup),/STRIPE_PRICE_DOES_NOT_MATCH/);
 }
 await assert.rejects(run(monthly,{...setup,recurring:monthly.recurring}),/STRIPE_PRICE_DOES_NOT_MATCH/);
 assert.equal(writes.length,0);
 await run(monthly,setup);
 assert.deepEqual(writes.map(w=>w[0]),["commercial_market_prices","owner_workspace_records"]);
 assert.equal(writes[0][1].recurring_monthly_price,59);
 assert.equal(writes[0][1].recurring_setup_fee,99);
 assert.equal(writes[1][1].status,"published");
});
