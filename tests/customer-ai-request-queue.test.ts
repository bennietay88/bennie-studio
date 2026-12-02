import assert from "node:assert/strict";
import test from "node:test";
import { aiRequestFingerprint, processCustomerAiRequest } from "../server/customerAiRequestQueue.ts";
import { readFileSync } from "node:fs";
test("durable request identity ignores key order but not changed input",()=>{
 assert.equal(aiRequestFingerprint({a:1,b:{z:2,y:3}}),aiRequestFingerprint({b:{y:3,z:2},a:1}));
 assert.notEqual(aiRequestFingerprint({input:"first"}),aiRequestFingerprint({input:"second"}));
});
test("a duplicate worker delivery does not run a second paid generation",async()=>{
 const old=process.env.CUSTOMER_AI_ASYNC_ENABLED;process.env.CUSTOMER_AI_ASYNC_ENABLED="true";
 try{
  let claimed=false;let runs=0;
  const db={rpc:async(name:string,args:any)=>{
   if(name==="claim_customer_ai_request"){if(claimed)return {data:null,error:null};claimed=true;return {data:{id:"job",user_id:"user",request_id:"request",payload:{request_id:"request"}},error:null};}
   assert.equal(name,"settle_customer_ai_request");assert.equal(args.p_success,true);return {data:{status:"completed"},error:null};
  }};
  const guard=async(_req:any,_res:any,next:any)=>next();
  const generate=async(req:any,res:any)=>{runs++;assert.equal(req.user.id,"user");assert.ok(req.aiJobLease.token);return res.json({success:true,output:"result"});};
  const result=await Promise.all([processCustomerAiRequest(db,"job",guard,generate),processCustomerAiRequest(db,"job",guard,generate)]);
  assert.equal(runs,1);assert.ok(result.some(r=>r.status==="completed"));assert.ok(result.some(r=>r.status==="not_claimed"));
 }finally{if(old===undefined)delete process.env.CUSTOMER_AI_ASYNC_ENABLED;else process.env.CUSTOMER_AI_ASYNC_ENABLED=old;}
});
test("worker rechecks entitlement and never executes a denied request",async()=>{
 const old=process.env.CUSTOMER_AI_ASYNC_ENABLED;process.env.CUSTOMER_AI_ASYNC_ENABLED="true";
 try{
  const db={rpc:async(name:string,args:any)=>name==="claim_customer_ai_request"?{data:{id:"job",user_id:"user",request_id:"request",payload:{}},error:null}:(assert.equal(args.p_success,false),{data:{status:"failed"},error:null})};
  const result=await processCustomerAiRequest(db,"job",async(_req:any,res:any)=>res.status(403).json({error:"denied"}),async()=>{throw Error("provider must not run");});
  assert.equal(result.status,"failed");
 }finally{if(old===undefined)delete process.env.CUSTOMER_AI_ASYNC_ENABLED;else process.env.CUSTOMER_AI_ASYNC_ENABLED=old;}
});
test("queue remains opt-in and the cold public shell defers editor templates",()=>{
 const queue=readFileSync("server/customerAiRequestQueue.ts","utf8");
 const sql=readFileSync("supabase/migrations/20261202030000_customer_ai_request_queue.sql","utf8");
 assert.match(queue,/CUSTOMER_AI_ASYNC_ENABLED === "true"/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/i);
 assert.match(sql,/REVOKE ALL ON public.customer_ai_requests FROM PUBLIC,anon,authenticated/i);
 assert.match(sql,/SET debit_id=\(d->>'debit_id'\)::uuid/);
 const app=readFileSync("src/App.tsx","utf8");
 assert.doesNotMatch(app,/^import \{ normalizeWebsiteForPreview \}/m);
 assert.match(app,/await import\("\.\/lib\/websiteButtons"\)/);
});
