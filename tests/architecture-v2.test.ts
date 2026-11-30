import test from "node:test";
import assert from "node:assert/strict";
import { publicSubscriptionAllowed } from "../src/lib/billingLifecycle.js";
const now = Date.parse("2026-11-29T00:00:00Z");
const future = "2026-11-30T00:00:00Z";
const past = "2026-11-28T00:00:00Z";
test("public subscription policies preserve explicit trial and handover differences", () => {
  assert.equal(publicSubscriptionAllowed({subscription_status:"active"}, {}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"past_due",subscription_grace_until:future}, {}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"past_due",subscription_grace_until:past}, {}, now), false);
  assert.equal(publicSubscriptionAllowed({subscription_status:"trialing",trial_ends_at:future}, {allowTrial:true}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"trialing",trial_ends_at:future}, {}, now), false);
  assert.equal(publicSubscriptionAllowed({subscription_status:"cancelled",handover_grace_until:future}, {allowHandover:true}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"cancelled",handover_grace_until:future}, {}, now), false);
  assert.equal(publicSubscriptionAllowed({subscription_status:"past_due",subscription_grace_until:"invalid"}, {}, now), false);
});

import { createAuthenticateRequest } from "../server/authenticateRequest.js";
import { resolveSiteBusiness } from "../server/websiteAdminScope.js";
test("authentication rejects missing tokens without contacting auth provider", async () => {
  let calls=0; let status=0; let nextCalled=false;
  const auth=createAuthenticateRequest({auth:{getUser:async()=>{calls++;return {data:{user:null},error:null};}}});
  const res={status(code:number){status=code;return this;},json(){return this;}};
  await auth({headers:{},method:"GET",path:"/api/test"},res,()=>{nextCalled=true;});
  assert.equal(status,401);assert.equal(calls,0);assert.equal(nextCalled,false);
});
test("site scope never accepts an inactive or unrelated staff profile", async () => {
  const db={from(){throw Error("unexpected database lookup");}};
  assert.equal(await resolveSiteBusiness(db,{role:"business_admin",status:"suspended",business_id:"b"},"site"),null);
  assert.equal(await resolveSiteBusiness(db,{role:"platform_staff",status:"active",business_id:"b"},"site"),null);
  assert.equal(await resolveSiteBusiness(db,{role:"super_admin",status:"active"},""),null);
  assert.equal(await resolveSiteBusiness(db,{role:"business_admin",status:"active",business_id:"b"},"site"),"b");
});

import { canClaimAsyncJob, shouldRetryAsyncJobFailure } from "../server/jobQueue.js";
test("worker claims only due queued jobs within their attempt budget", () => {
 const ready={status:"queued" as const,attempts:1,max_attempts:3,run_after:past};
 assert.equal(canClaimAsyncJob(ready,now),true);
 assert.equal(canClaimAsyncJob({...ready,status:"failed"},now),false);
 assert.equal(canClaimAsyncJob({...ready,status:"completed"},now),false);
 assert.equal(canClaimAsyncJob({...ready,attempts:3},now),false);
 assert.equal(canClaimAsyncJob({...ready,run_after:future},now),false);
 assert.equal(canClaimAsyncJob({...ready,run_after:"invalid"},now),false);
});
test("unsupported legacy job types are not advertised or retried", () => {
 assert.equal(shouldRetryAsyncJobFailure({job_type:"ai_generation",attempts:1,max_attempts:3}),false);
 assert.equal(shouldRetryAsyncJobFailure({job_type:"local_seo_audit",attempts:1,max_attempts:3}),false);
 assert.equal(shouldRetryAsyncJobFailure({job_type:"website_audit",attempts:1,max_attempts:3},503),true);
});
