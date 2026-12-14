import {readLocalCampaignPolicy} from "../server/localCampaignPolicy.js";
import {createClient} from "@supabase/supabase-js";
import {createLocalResendSender} from "../server/localResendSender.js";
import {localQueueSummary,processLocalOutreach,salesExecutionMode,MODE_KEY} from "../server/localOutreachQueue.js";
import {runSalesDelivery} from "../server/salesOperations.js";
import {isProductionConfigProfile} from "../server/appConfigProfile.js";
const args=new Set(process.argv.slice(2));
async function main(){
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI||!isProductionConfigProfile())throw Error("LOCAL_PRODUCTION_PROFILE_REQUIRED");
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const expected=process.env.LOCAL_WORKER_PROJECT_REF;
 if(!url||!key||!expected||! /^[a-z0-9]{20}$/.test(expected)||new URL(url).origin!=="https://"+expected+".supabase.co")throw Error("EXPLICIT_SUPABASE_PROJECT_REQUIRED");
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const appUrl=(process.env.APP_PUBLIC_URL||"https://app.bennietay.com").replace(/\/+$/,"");
 if(appUrl!=="https://app.bennietay.com")throw Error("CANONICAL_APP_URL_REQUIRED");
 const sender=createLocalResendSender(db,appUrl);
 const mode=await salesExecutionMode(db);
 const summary=await localQueueSummary(db);
 if(args.has("--enable-local")||args.has("--enable-cloud")){
  if(!args.has("--confirm-drained-and-deployed")||args.has("--run"))throw Error("CONFIRM_DEPLOYED_AND_DRAINED_REQUIRED");
  const next=args.has("--enable-local")?"local":"cloud";
  if(next==="cloud"){
   const automation=await readLocalCampaignPolicy(db);
   if(automation&&automation.state!=="stopped")throw Error("STOP_AUTOMATIC_CAMPAIGN_BEFORE_CLOUD_MODE");
   const pending=await db.from("sales_messages").select("id",{head:true,count:"exact"}).contains("provider_payload",{localAutoFollowUp:true}).in("status",["draft","queued","approved","sending"]);
   if(pending.error||pending.count!==0)throw Error("RECONCILE_AUTOMATIC_CAMPAIGN_BEFORE_CLOUD_MODE");
  }
  if(args.has("--enable-local")&&args.has("--enable-cloud"))throw Error("CHOOSE_ONE_MODE");
  if(summary.counts.processing||summary.counts.queued)throw Error("DRAIN_OR_RECONCILE_LOCAL_QUEUE_FIRST");
  const {count,error}=await db.from("sales_messages").select("id",{count:"exact",head:true}).eq("status","sending").not("prospect_id","is",null).is("lead_id",null);
  if(error||count!==0)throw Error("DRAIN_OR_RECONCILE_IN_FLIGHT_SALES_FIRST");
  if(next==="local")await sender.check();
  const write=await db.from("settings").upsert({id:MODE_KEY,content:{mode:next},updated_at:new Date().toISOString()},{onConflict:"id"});
  if(write.error)throw Error("MODE_UPDATE_FAILED");
  console.log(JSON.stringify({mode:next,changed:true,noEmailSent:true}));return;
 }
 if(!args.has("--run")){
  await sender.check();
  console.log(JSON.stringify({mode,queue:summary.counts,providerConfigured:true,noEmailSent:true}));return;
 }
 if(!args.has("--confirm-approved-delivery")||mode!=="local")throw Error("LOCAL_MODE_AND_EXPLICIT_RUN_CONFIRMATION_REQUIRED");
 await sender.check();
 const start=process.cpuUsage();
 const direct=await processLocalOutreach(db,sender.send,5);
 let approved:unknown=null;
 // Never switch provider to work around its quota, and never automatically retry
 // uncertain receipts. A manually confirmed batch is limited to ten total jobs.
 if(!direct.stopped&&args.has("--include-approved")&&await salesExecutionMode(db)==="local"){
  approved=await runSalesDelivery({db,send:sender.send,scope:"prospects",limit:5,stopOnSharedProviderFailure:true});
 }
 const cpu=process.cpuUsage(start);
 console.log(JSON.stringify({direct,approved,localCpuMs:Math.round((cpu.user+cpu.system)/1000),note:"Provider acceptance is not inbox delivery."}));
}
main().catch(error=>{const code=error instanceof Error&&/^[A-Z0-9_]{1,100}$/.test(error.message)?error.message:"LOCAL_WORKER_REVIEW_REQUIRED";console.error(JSON.stringify({error:code,action:"Inspect queue and provider receipts before any retry."}));process.exitCode=1;});
