import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {autoFollowUpCopy,autoCopyHash,campaignSendingWindow,localCampaignSchema} from "../server/localCampaignPolicy.js";
test("Day 4 and 10 automatic copy is threaded, pinned and contains no unsupported evidence",()=>{
 for(const stage of [1,2] as const){
  const copy=autoFollowUpCopy(stage,"Re: A website idea");
  assert.equal(copy.subject,"Re: A website idea");
  assert.doesNotMatch(copy.body_text,/\{\{|I reviewed|I prepared|https?:\/\//);
  assert.match(copy.body_text,/reply and I will stop/);
  assert.notEqual(autoCopyHash(copy.subject,copy.body_text),autoCopyHash(copy.subject,copy.body_text+" changed"));
 }
 assert.notEqual(autoFollowUpCopy(1,"X").revision,autoFollowUpCopy(2,"X").revision);
});
test("send window is DST-aware and excludes weekends and unverified multi-zone countries",()=>{
 assert.equal(campaignSendingWindow("GB",new Date("2026-12-14T09:00:00Z")),true);
 assert.equal(campaignSendingWindow("GB",new Date("2026-07-06T08:00:00Z")),true);
 assert.equal(campaignSendingWindow("GB",new Date("2026-12-13T12:00:00Z")),false);
 assert.equal(campaignSendingWindow("GB",new Date("2026-12-14T17:00:00Z")),false);
 assert.equal(campaignSendingWindow("MY",new Date("2026-12-14T01:00:00Z")),true);
 assert.equal(campaignSendingWindow("US",new Date("2026-12-14T12:00:00Z")),false);
 assert.equal(localCampaignSchema.safeParse({state:"active",dailyLimit:100}).success,false);
});
test("hosted delivery never dispatches opted-in automatic lane; local queue requires explicit current approval",()=>{
 const engine=readFileSync("server/salesOperations.ts","utf8");
 assert.match(engine,/candidate\.provider_payload\?\.localAutoFollowUp===true&&!input\.automaticFollowUpGuard/);
 assert.match(engine,/status: automatic&&i===0\?"queued":"draft"/);
 assert.match(engine,/approvedCopyHash:autoCopyHash/);
 const queue=readFileSync("server/localOutreachQueue.ts","utf8");
 assert.match(queue,/policy\?\.state==="active"&&Date\.parse\(job\.created_at\)>=Date\.parse\(policy\.activatedAt\)/);
 const scheduler=readFileSync("server/localCampaignAutomation.ts","utf8");
 assert.match(scheduler,/FRESH_MAILBOX_PROBE_REQUIRED/);
 assert.match(scheduler,/REPLY_SYNC_INCOMPLETE/);
 assert.match(scheduler,/salesEmailPermissionBlockReason\(latest,new Date\(\)\)/);
 assert.match(scheduler,/reserveDailyAttempt\(db,current\.dailyLimit\)/);
 assert.match(scheduler,/automaticFollowUpGuard:message=>gate/);
 assert.match(scheduler,/current\?\.state!=="active"/);
});

test("local-only automatic scheduling is independent of global direct routing",()=>{
 const scheduler=readFileSync("server/localCampaignAutomation.ts","utf8");
 const sender=readFileSync("server/localResendSender.ts","utf8");
 const route=readFileSync("server/salesAutomationRoutes.ts","utf8");
 assert.match(scheduler,/if\(managementOnly\|\|process\.env\.VERCEL\|\|process\.env\.VERCEL_ENV\|\|process\.env\.CI/);
 assert.match(scheduler,/const policy=existing\|\|await bootstrap\(\)/);
 assert.match(scheduler,/if\(policy\.state!=="active"\)/);
 assert.match(scheduler,/await verifyReplyMailbox\(db,sender,mailbox,probe\.id,now,subject\)/);
 assert.match(scheduler,/const claim=await db\.from\("settings"\)\.insert\(\{id:PROBE_KEY/);
 assert.match(sender,/if\(!localRuntime\)throw Error\("LOCAL_PRODUCTION_PROFILE_REQUIRED"\)/);
 assert.match(sender,/permittedAutomatic=localRuntime&&!explicitDirect&&message\.provider_payload\?\.localAutoFollowUp===true/);
 assert.match(route,/localAutoPolicyId=policy\?\.state==="active"\?policy\.id:undefined/);
});

test("hosted cron filters local automatic rows before querying the delivery batch",()=>{
 const api=readFileSync("api/index.ts","utf8");
 const engine=readFileSync("server/salesOperations.ts","utf8");
 assert.match(api,/processDueSalesMessages = async[\s\S]*?runSalesDelivery\(\{\s*excludeLocalAutomatic: true/);
 assert.match(engine,/input\.excludeLocalAutomatic\|\|input\.scope==="prospects"/);
 assert.match(engine,/if\(candidate\.provider_payload\?\.localAutoFollowUp===true&&!input\.automaticFollowUpGuard\)continue/);
});
