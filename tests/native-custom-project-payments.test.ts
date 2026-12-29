import assert from "node:assert/strict";
import test from "node:test";
import {createCustomProjectAgreement} from "../src/lib/customProjectAgreement";
import {quoteSignature,proposalCanShare} from "../server/commercialProposal";
import {createNativeProjectCheckout,recordNativeProjectPayment,nativeProjectView,nativeProjectState,nativeProjectMode,advanceNativeProject,approveNativeProjectReview} from "../server/nativeCustomProjectRoutes";
const secret="isolated-test-secret";
function fixture(mode:"test"|"live"="test",plan:"deposit"|"full"="deposit"){
 const agreement=createCustomProjectAgreement("corporate",plan)!;
 let row:any={id:"p1",lead_id:"l1",business_id:null,title:"Business Website",package_name:"Business Website",value:0,amount:0,setup_fee:agreement.totalPayable/100,scope:["Five pages"],outcome:"Agreed project",status:"Accepted",expires_at:"2099-12-31",valid_until:"2099-12-31",accepted_email:"buyer@example.invalid",proposal_token:"token",updated_at:"2026-12-14T00:00:00Z",config:{market:"MY",currency:"MYR",pilotId:"custom-wordpress",commitmentMonths:0,billing:"one_time",scopeNotes:"Reviewed scope",customProjectAgreement:agreement,approvalState:"approved"}};
 row.config.approvalSignature=quoteSignature(row,secret);
 row.config.acceptance={termsAcceptedAt:"2026-12-14T00:00:00Z",quoteSignature:quoteSignature(row,secret)};
 const sessions=new Map<string,any>(),keys=new Map<string,string>(),ledger=new Map<string,any>();
 let createCalls=0,guard=true,rejectAttachment=false,leadWrites=0,savedBuild:any=null;
 const db:any={rpc:async()=>({data:guard,error:null}),from(table:string){
  if(table==="custom_project_builds"){
   const filter:Record<string,any>={};
   const q:any={select(){return q},eq(k:string,v:any){filter[k]=v;return q},async maybeSingle(){return {data:savedBuild&&savedBuild.proposal_id===filter.proposal_id&&savedBuild.artifact_sha256===filter.artifact_sha256?structuredClone(savedBuild):null,error:null}}};
   return q;
  }
  const filter:Record<string,any>={};let payload:any;
  const q:any={select(){return q},eq(k:string,v:any){filter[k]=v;return q},update(p:any){payload=p;return q},async maybeSingle(){
   if(table==="leads")return {data:{email:"buyer@example.invalid"},error:null};
   if(table!=="proposals")throw Error(table);
   if(payload){
    if(filter.updated_at!==row.updated_at)return {data:null,error:null};
    if(rejectAttachment&&payload.config.nativeProject.state.initial?.sessionId){rejectAttachment=false;return {data:null,error:{message:"simulated attachment failure"}};}
    row={...row,...structuredClone(payload)};
   }
   return {data:structuredClone(row),error:null};
  },then(resolve:any,reject:any){if(table==="leads"&&payload)leadWrites++;return Promise.resolve({error:null}).then(resolve,reject)}};
  return q;
 }};
 const stripe:any={checkout:{sessions:{
  async create(p:any,o:any){createCalls++;if(keys.has(o.idempotencyKey))return structuredClone(sessions.get(keys.get(o.idempotencyKey)!));const id="cs_fixture_"+sessions.size;const s={id,url:"https://checkout.stripe.com/"+id,status:"open",payment_status:"unpaid",livemode:mode==="live",mode:"payment",currency:"myr",amount_total:p.line_items[0].price_data.unit_amount,metadata:p.metadata,customer_email:p.customer_email};keys.set(o.idempotencyKey,id);sessions.set(id,s);return structuredClone(s);},
  async retrieve(id:string){const s=sessions.get(id);if(!s)throw Error("missing session");return structuredClone(s);}
 }},charges:{async retrieve(id:string){for(const s of sessions.values())if(s.payment_intent?.latest_charge.id===id)return structuredClone(s.payment_intent.latest_charge);throw Error("missing charge");}},refunds:{async list(){return {has_more:false,data:[{id:"re_fixture",status:"succeeded",created:1797206400,currency:"myr",amount:1000}]}}}};
 const ctx={db,secret,finance:async(p:any)=>{const key=p.source_type+":"+p.source_id;if(ledger.has(key)){assert.equal(ledger.get(key).amount,p.amount);return;}ledger.set(key,p);},stripeClient:async()=>stripe,env:mode==="test"?{VERCEL_ENV:"preview",CUSTOM_PROJECT_ISOLATED_TEST_DB:"true",CUSTOM_PROJECT_TEST_DB_REF:"abcdefghijklmnopqrst",VITE_SUPABASE_URL:"https://abcdefghijklmnopqrst.supabase.co"}:{VERCEL_ENV:"production"}};
 const checkout=(stage:"initial"|"balance")=>createNativeProjectCheckout(ctx,structuredClone(row),stage,"https://app.example.invalid",mode);
 const pay=(stage:"initial"|"balance")=>{
  const s=sessions.get(row.config.nativeProject.state[stage].sessionId);
  s.status="complete";s.payment_status="paid";s.customer_details={email:s.customer_email};
  s.payment_intent={id:"pi_"+s.id,status:"succeeded",livemode:s.livemode,amount_received:s.amount_total,currency:"myr",latest_charge:{id:"ch_"+s.id,paid:true,disputed:false,amount_refunded:0,amount:s.amount_total,currency:"myr",livemode:s.livemode,metadata:s.metadata,balance_transaction:{id:"txn_"+s.id,source:"ch_"+s.id,amount:s.amount_total,fee:100,net:s.amount_total-100,currency:"myr"}}};
  return {id:"evt_"+s.id,created:1797206400,livemode:s.livemode,type:"checkout.session.completed",data:{object:structuredClone(s)}};
 };
 const view=()=>nativeProjectView(row,secret);
 const advance=(stage:string)=>advanceNativeProject(ctx,structuredClone(row),stage,"Actual fixture project evidence.");
 const advanceWithArtifact=(artifact:unknown)=>advanceNativeProject(ctx,structuredClone(row),"review","Actual fixture project evidence.",artifact);
 const approve=(recipient="buyer@example.invalid",reviewAt?:string)=>approveNativeProjectReview(ctx,structuredClone(row),recipient,reviewAt);
 return {ctx,checkout,pay,view,advance,advanceWithArtifact,approve,sessions,ledger,get row(){return structuredClone(row)},get createCalls(){return createCalls},get leadWrites(){return leadWrites},setBuild(build:any){savedBuild=build?{proposal_id:"p1",...build}:null},setGuard(v:boolean){guard=v},failAttachment(){rejectAttachment=true},tamper(){row.config.nativeProject.state.stage="approved"}};
}
test("native payment mode is off unless explicitly scoped; test is isolated from production",()=>{
 assert.equal(nativeProjectMode({}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"live",VERCEL_ENV:"preview"}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"test",VERCEL_ENV:"production",CUSTOM_PROJECT_ISOLATED_TEST_DB:"true",CUSTOM_PROJECT_TEST_DB_REF:"abcdefghijklmnopqrst",VITE_SUPABASE_URL:"https://abcdefghijklmnopqrst.supabase.co"}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"test",VERCEL_ENV:"preview"}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"test",VERCEL_ENV:"preview",CUSTOM_PROJECT_ISOLATED_TEST_DB:"true",CUSTOM_PROJECT_TEST_DB_REF:"abcdefghijklmnopqrst",VITE_SUPABASE_URL:"https://abcdefghijklmnopqrst.supabase.co"}),"test");
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"test",VERCEL_ENV:"preview",CUSTOM_PROJECT_ISOLATED_TEST_DB:"true"}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"test",VERCEL_ENV:"preview",CUSTOM_PROJECT_ISOLATED_TEST_DB:"true",CUSTOM_PROJECT_TEST_DB_REF:"fxwjwnnqaczdhschqgef",VITE_SUPABASE_URL:"https://fxwjwnnqaczdhschqgef.supabase.co"}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"test",VERCEL_ENV:"preview",CUSTOM_PROJECT_ISOLATED_TEST_DB:"true",CUSTOM_PROJECT_TEST_DB_REF:"abcdefghijklmnopqrst",VITE_SUPABASE_URL:"https://fxwjwnnqaczdhschqgef.supabase.co"}),null);
 assert.equal(nativeProjectMode({CUSTOM_PROJECT_PAYMENTS_MODE:"live",VERCEL_ENV:"production"}),"live");
});
test("complete sandbox deposit to delivery, customer approval, final balance and handover",async()=>{
 const f=fixture();
 await assert.rejects(f.checkout("balance"),/STAGE_UNAVAILABLE/);
 await f.checkout("initial");
 assert.equal((await f.checkout("initial")).reused,true);
 assert.equal(f.createCalls,1);
 const initial=f.pay("initial");
 const bad={...initial,data:{object:{...initial.data.object,amount_total:1}}};
 await assert.rejects(recordNativeProjectPayment(f.ctx,bad),/EVENT_MISMATCH/);
 await assert.rejects(recordNativeProjectPayment(f.ctx,initial,true),/MERCHANT_SCOPE/);
 assert.equal(await recordNativeProjectPayment(f.ctx,initial),true);
 await recordNativeProjectPayment(f.ctx,initial);
 assert.equal(f.view()?.stage,"paid_initial");
 await assert.rejects(f.advance("handed_over"),/TRANSITION_INVALID/);
 await f.advance("in_delivery");await f.advance("review");
 await assert.rejects(f.approve("wrong@example.invalid"),/APPROVAL_INVALID/);
 await assert.rejects(f.approve("buyer@example.invalid","old-review"),/APPROVAL_INVALID/);
 await f.approve();
 await assert.rejects(f.advance("handed_over"),/RECEIPT_MISSING/);
 await f.checkout("balance");
 await recordNativeProjectPayment(f.ctx,f.pay("balance"));
 await f.advance("handed_over");await f.advance("closed");
 assert.equal(f.view()?.stage,"closed");
 assert.equal(f.view()?.balancePaid,true);
 assert.equal(f.ledger.size,0);
 assert.equal(f.leadWrites,0);
});
test("live-shaped fixture records exact idempotent income and refunds without real network calls",async()=>{
 const f=fixture("live","full");
 await f.checkout("initial");
 const paid=f.pay("initial");
 await recordNativeProjectPayment(f.ctx,paid);await recordNativeProjectPayment(f.ctx,paid);
 assert.equal(f.ledger.size,1);
 assert.equal([...f.ledger.values()][0].amount,1425);
 await f.advance("in_delivery");await f.advance("review");await f.approve();
 await assert.rejects(f.checkout("balance"),/STAGE_UNAVAILABLE/);
 const session=[...f.sessions.values()][0];const charge=session.payment_intent.latest_charge;charge.amount_refunded=1000;
 await recordNativeProjectPayment(f.ctx,{id:"evt_refund",type:"charge.refunded",created:1797206400,livemode:true,data:{object:structuredClone(charge)}});
 assert.equal(f.ledger.size,2);
 assert.equal(f.view()?.hold,true);
 await assert.rejects(f.advance("handed_over"),/TRANSITION_INVALID/);
});
test("missing database guard or altered signed state cannot authorize a checkout",async()=>{
 const f=fixture();f.setGuard(false);await assert.rejects(f.checkout("initial"),/GUARD_NOT_READY/);assert.equal(f.createCalls,0);
 f.setGuard(true);await f.checkout("initial");f.tamper();assert.equal(f.view(),null);await assert.rejects(f.checkout("initial"),/STATE_INVALID/);
});
test("a failed session attachment retries the same persisted Stripe reservation",async()=>{
 const f=fixture();f.failAttachment();await assert.rejects(f.checkout("initial"),/CONCURRENT_UPDATE/);
 assert.equal(f.sessions.size,1);await f.checkout("initial");assert.equal(f.sessions.size,1);assert.equal(f.createCalls,2);
});
test("signed accepted native project remains viewable after quote expiry for final balance and handover",()=>{
 const f=fixture();const row=f.row;
 row.expires_at="2020-01-01";row.valid_until="2020-01-01";
 row.config.approvalSignature=quoteSignature(row,secret);row.config.acceptance.quoteSignature=quoteSignature(row,secret);
 assert.equal(proposalCanShare(row,secret),true);
 row.status="Sent";assert.equal(proposalCanShare(row,secret),false);
});

test("a saved WordPress archive cannot be approved under a different page builder or page count",async()=>{
 const f=fixture();
 await f.checkout("initial");
 await recordNativeProjectPayment(f.ctx,f.pay("initial"));
 await f.advance("in_delivery");
 const digest="a".repeat(64);
 f.setBuild({theme_slug:"sitefoundry-project",artifact_sha256:digest,plan:{builderMode:"gutenberg",pages:[{slug:"home"},{slug:"services"},{slug:"contact"}]}});
 const base={siteUrl:"https://client.example.invalid",themeSlug:"sitefoundry-project",sha256:digest};
 await assert.rejects(f.advanceWithArtifact({...base,builderMode:"elementor_pro",pageCount:3}),/WP_APPROVAL_BUILDER_MISMATCH/);
 await assert.rejects(f.advanceWithArtifact({...base,builderMode:"gutenberg",pageCount:4}),/WP_APPROVAL_PAGE_COUNT_MISMATCH/);
 const result=await f.advanceWithArtifact({...base,builderMode:"gutenberg",pageCount:3});
 const state=nativeProjectState(result,secret);
 assert.equal(state?.stage,"review");
 assert.equal(state?.review?.wordpress?.builderMode,"gutenberg");
 assert.equal(state?.review?.wordpress?.pageCount,3);
});

