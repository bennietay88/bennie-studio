import {projectFeed,checkJobicyStatuses} from "../server/localProjectFeed.js";
import {readLocalProjectStore,saveLocalProjectStore,updateLocalProjectStore} from "../server/localProjectStore.js";
import {detectCountry,mergeProjects,selectDiscoveryWindow,type Project} from "../src/lib/localProjectDiscovery.js";
import {startLocalProjectDiscoveryScheduler} from "../server/localProjectScheduler.js";
import {startLocalSnapshots} from '../server/localContinuity.mjs';
import {acquireWorkspaceLock} from '../server/localWorkspaceLock.mjs';
import {registerLocalResources} from "../server/localResourcesV7.mjs";
import {loadRevenue} from "../server/localRevenueOS.js";
import {activeGoal} from "../src/lib/localGrowth.mjs";
import {localDay} from "../src/lib/localResourcesV7.mjs";
import {homedir} from "node:os";
import {registerLocalRevenueOS} from "../server/localRevenueOS.js";
import {registerLocalCustomerMail} from "../server/localCustomerMail.js";
import {registerLocalSalesSprint,registerLocalSprintTasks} from "../server/localSalesSprint.js";
import {registerLocalSeoHealth} from "../server/localSeoHealth.js";
import {registerLocalDemandWorkbench} from "../server/localDemandWorkbench.js";
import {registerLocalSalesOperating} from "../server/localSalesOperating.js";
import {registerLocalCustomerWorkspace} from "../server/localCustomerWorkspace.js";
import {registerAdminLeadMutationRoutes} from "../server/adminLeadOperationsRoutes.js";
import {registerUnifiedCrmRoutes} from "../server/unifiedCrmRoutes.js";
import {createLocalDocumentTools,LocalScreenshotInput,LocalPdfInput} from "../server/localDocumentTools.js";
import {createLocalAdvancedTools,LocalResearchInput,LocalDiscoveryInput,LocalDraftInput,FinanceExportInput} from "../server/localAdvancedTools.js";
import {createLocalOperationsWorker} from "../server/localOperationsWorker.js";
import {registerCampaignManagementRoutes} from "../server/campaignManagementRoutes.js";
import {registerOwnerOperationsRoutes} from "../server/ownerOperationsRoutes.js";
import {createLocalOwnerOperationsWorker} from "../server/localOwnerOperationsWorker.js";
import {registerPlatformSiteCmsRoutes} from "../server/platformSiteCmsRoutes.js";
import {registerPortfolioCmsRoutes} from "../server/portfolioCms/routes.js";
import {registerAdminCatalogueReadRoutes} from "../server/adminCommercialCatalogueRoutes.js";
import {registerOutreachCompletionRoutes} from "../server/outreachCompletionRoutes.js";
import {createLocalCampaignAutomation} from "../server/localCampaignAutomation.js";
/** Dedicated loopback-only outreach workspace. No cloud cron, payment,
 * provisioning or public webhook endpoints are exposed by this server.
 * Browser holds only the public Supabase key; the server role stays here.
 */
import express,{type RequestHandler} from "express";
import path from "node:path";
import {existsSync} from "node:fs";
import {createClient} from "@supabase/supabase-js";
import {z} from "zod";
import {createAuthenticateRequest} from "../server/authenticateRequest.js";
import {createBusinessAccess} from "../server/businessAccess.js";
import {canManageSalesOperations,runSalesDelivery} from "../server/salesOperations.js";
import {registerProspectImportRoutes} from "../server/prospectImportRoutes.js";
import {registerProspectLifecycleRoutes} from "../server/prospectLifecycleRoutes.js";
import {registerSalesInboxRoutes} from "../server/salesInboxRoutes.js";
import {registerSalesTaskRoutes} from "../server/salesTaskRoutes.js";
import {registerSalesExecutionRoutes,registerSalesAdministrationRoutes} from "../server/salesAutomationRoutes.js";
import {parseProspectCsv,attachUploaderOutreachDeclaration} from "../src/lib/prospectImport.js";
import {scoreProspect} from "../src/lib/prospectScoring.js";
import {SharedAbuseProtection} from "../server/sharedAbuseProtection.js";
import {salesExecutionMode,processLocalOutreach,localQueueSummary} from "../server/localOutreachQueue.js";
import {createLocalResendSender} from "../server/localResendSender.js";
import {isPublicSupabaseKey} from "../server/localPublicConfig.mjs";
import {isProductionConfigProfile} from "../server/appConfigProfile.js";
import {localWorkspaceRequestAllowed,localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";

async function main(){
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI||!isProductionConfigProfile())throw Error("LOCAL_PRODUCTION_PROFILE_REQUIRED");
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
 const anon=process.env.VITE_SUPABASE_ANON_KEY;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const expected=process.env.LOCAL_WORKER_PROJECT_REF;
 if(!url||!anon||!isPublicSupabaseKey(anon)||anon===key||!key||!expected||! /^[a-z0-9]{20}$/.test(expected)||new URL(url).origin!=="https://"+expected+".supabase.co"||process.env.VITE_SUPABASE_URL!==url)throw Error("EXPLICIT_SUPABASE_PROJECT_REQUIRED");
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const browserAuth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const app=express(),port=Number(process.env.LOCAL_OUTREACH_PORT||4317);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error("INVALID_LOCAL_PORT");
 const host="127.0.0.1:"+port,origin="http://"+host;
 const dist=path.resolve("dist-local-outreach"),html=path.join(dist,"local-outreach.html");
 if(!existsSync(html))throw Error("BUILD_LOCAL_FRONTEND_FIRST");
 const processLock=acquireWorkspaceLock(path.join(homedir(),'.config','bennie-studio'),process.pid,{recoverStale:true});process.once('exit',()=>processLock.release());
 if(processLock.recovered)console.log('Previous dead-process lock safely preserved and recovered.');
 const publicAppUrl=()=>"https://app.bennietay.com";
 const sender=createLocalResendSender(db,publicAppUrl());
 const automation=createLocalCampaignAutomation(db,sender);
 const operations=createLocalOperationsWorker(db,publicAppUrl());
 const ownerOperations=createLocalOwnerOperationsWorker(db);
 const advanced=createLocalAdvancedTools(db);
 const documents=createLocalDocumentTools(db);
 const authenticateUser=createAuthenticateRequest(browserAuth);
 const {getProfileForUser}=createBusinessAccess(db);
 const authenticate:RequestHandler=(req,res,next)=>{void authenticateUser(req,res,async()=>{
  try{const profile=await getProfileForUser((req as any).user.id);if(profile.role!=="super_admin"||profile.status!=="active")return res.status(403).json({error:"Active owner account required."});next();}
  catch{return res.status(403).json({error:"Active owner account required."});}
 });};
 const limiter=new SharedAbuseProtection({requireShared:true,hashSecret:key,redis:{async eval(_script,keys,args){
  const {data,error}=await db.rpc("bs_consume_abuse_quota",{p_key:keys[0],p_max:Number(args[0]),p_window_ms:Number(args[1])});
  if(error)throw Error("LOCAL_RATE_LIMIT_UNAVAILABLE");return data;
 }}});
 const rateLimit=(options:{windowMs:number;max:number;keyPrefix:string;key?:(req:any)=>string}):RequestHandler=>(req,res,next)=>{void limiter.consume({keyPrefix:options.keyPrefix,identity:options.key?.(req)||String((req as any).user?.id||"local-owner"),windowMs:options.windowMs,max:options.max,sensitive:true}).then(r=>{
  if(r.status==="allowed")next();else res.status(r.status==="limited"?429:503).json({error:"Request limit or shared quota unavailable."});
 }).catch(()=>res.status(503).json({error:"Shared quota unavailable."}));};
 function validateBody<T extends z.ZodTypeAny>(schema:T,req:any,res:any):z.infer<T>|null{
  const result=schema.safeParse(req.body);if(!result.success){res.status(400).json({error:"Invalid request body"});return null;}return result.data;
 }
 const UUID_SCHEMA=z.string().uuid(),EMAIL_SCHEMA=z.string().email().max(254);
 const blocked=async():Promise<never>=>{throw Error("NOT_AVAILABLE_IN_LOCAL_OUTREACH");};
 app.disable("x-powered-by");
 app.use((req,res,next)=>{
  if(!localWorkspaceRequestAllowed({host:req.headers.host,origin:req.headers.origin,fetchSite:req.headers["sec-fetch-site"] as string|undefined,remoteAddress:req.socket.remoteAddress},host,origin))return res.status(403).end();
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' "+new URL(url).origin+" wss://"+new URL(url).hostname+"; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if(req.path.startsWith("/api/")&&!localWorkspaceApiAllowed(req.method,req.path))return res.status(404).json({error:"This operation remains in Bennie Studio's hosted workspace."});
  next();
 });
 // Read-only loopback instance check, used by the launcher to reuse this exact server.
 app.get("/api/local-workspace/instance",(_req,res)=>res.json({workspace:"bennie-revenue-os-v10",...processLock.identity}));
 const normalJson=express.json({limit:"600kb"});
 const projectJson=express.json({limit:"6mb"});
 const backupJson=express.json({limit:"96mb"});
 // Project Discovery records are private files on this Mac, never Supabase rows.
 app.get("/api/local-workspace/projects",authenticate,async(req:any,res)=>{
  try{return res.json(await readLocalProjectStore(req.user.id));}
  catch{return res.status(503).json({error:"Local project records are unavailable."});}
 });
 app.post("/api/local-workspace/projects",authenticate,projectJson,async(req:any,res)=>{
  try{
   const body=req.body;
   if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).some(k=>!["projects","scheduleHours","targetCountries"].includes(k)))return res.status(400).json({error:"Invalid local project store request."});
   const saved=await saveLocalProjectStore(req.user.id,{projects:body.projects,scheduleHours:body.scheduleHours,targetCountries:body.targetCountries});
   return res.json(saved);
  }catch(error){
   const code=error instanceof Error?error.message:"LOCAL_PROJECT_SAVE_FAILED";
   const status=["PROJECT_LIMIT_EXCEEDED","INVALID_OR_DUPLICATE_PROJECT_RECORD","INVALID_PROJECT_SCHEDULE","INVALID_PROJECT_COUNTRIES"].includes(code)?400:503;
   return res.status(status).json({error:status===400?code:"Local project records could not be saved."});
  }
 });
 // Whole-store restoration can exceed 600 KB after a year. Authenticate first;
 // ordinary routes retain their previous request limit and loopback boundary.
 app.use((req,res,next)=>{
  if(req.method==='POST'&&['/api/local-workspace/revenue-os','/api/local-workspace/operating'].includes(req.path)&&req.headers['x-revenue-backup']==='restore')return authenticate(req,res,()=>backupJson(req,res,(err?:unknown)=>{if(err)return next(err);if(req.body?.kind!=='restore')return res.status(400).json({error:'Large request is reserved for backup restore.'});next();}));
  return normalJson(req,res,next);
 });
 app.get("/api/local-workspace/project-feed",authenticate,async(_req,res)=>{res.setHeader("Cache-Control","no-store");return res.json(await projectFeed());});
 app.post("/api/local-workspace/project-discover",authenticate,async(req:any,res)=>{
  res.setHeader("Cache-Control","no-store");
  try{
   const feed=await projectFeed();
   const selected=selectDiscoveryWindow<Partial<Project>>(feed.items||[]);
   const store=await readLocalProjectStore(req.user.id);
   const items=selected.items.filter(item=>{
    const country=item.country&&item.country!=="Unknown"?item.country:detectCountry([item.location,item.brief,item.title].filter(Boolean).join(" "));
    return country==="Unknown"||store.targetCountries.includes(country as any);
   });
   await updateLocalProjectStore(req.user.id,current=>({
    ...current,
    projects:mergeProjects(current.projects,items),
    lastDiscoveryAt:new Date().toISOString(),
    lastDiscoveryCount:items.length,
    unavailableSources:feed.unavailable||[]
   }));
   try{
    const saved=await readLocalProjectStore(req.user.id);
    const statuses=await checkJobicyStatuses(saved.projects.filter((p:Project)=>p.source==="Jobicy"&&p.sourceId).map((p:Project)=>p.sourceId));
    if(statuses.size)await updateLocalProjectStore(req.user.id,current=>({...current,projects:current.projects.map((p:Project)=>{
     const status=p.sourceId?statuses.get(p.sourceId):undefined;
     return status&&status!=="Unverified"&&p.statusOverride!=="true"?{...p,listingStatus:status}:p;
    })}));
   }catch{/* A failed status lookup must not discard public listings. */}
   const finalStore=await readLocalProjectStore(req.user.id);
   const finalItems=items.map(item=>finalStore.projects.find((saved:Project)=>saved.url===item.url)||item);
   return res.json({...feed,items:finalItems,window:selected.window});
  }catch{return res.status(503).json({error:"Local discovery source check failed. Saved records are unchanged."});}
 });
 const common={app,authenticate,supabaseAdmin:db,getProfileForUser,validateBody,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,getClientIp:()=>"127.0.0.1",publicAppUrl,processDueSalesMessages:blocked,sendDirectSalesEmail:sender.sendExplicitDirect,localDirectExecution:true,sendFunnelEmail:blocked,UNIFIED_FUNNEL_TIERS_ENABLED:false};
 // Existing direct-send route queues in local mode; cloud mode cannot dispatch
 // through this local server. Check mode before queue/approval actions.
 app.use("/api/admin",authenticate,async(req,res,next)=>{
  if(req.method==="POST"&&(/\/approve$|\/enroll$/.test(req.path))){
   try{if(await salesExecutionMode(db)!=="local")return res.status(409).json({code:"LOCAL_EXECUTION_NOT_ENABLED",error:"Local execution has not been activated. Complete the hosted release and queue rollout first. No email was attempted."});}catch{return res.status(503).json({code:"SALES_EXECUTION_MODE_UNAVAILABLE",error:"Execution mode unavailable. No email was attempted."});}
  }
  next();
 });
 registerProspectImportRoutes({...common,z,uuidSchema:UUID_SCHEMA,publicUrlSchema:z.string().url().refine(v=>/^https?:\/\//i.test(v)),canManageSalesOperations,parseProspectCsv,attachUploaderOutreachDeclaration,scoreProspect,publishJobToQstash:blocked,getJobWorkerSecret:()=>null,qstashConfigured:false,processQueuedJob:blocked,processRateLimit:rateLimit({windowMs:60000,max:6,keyPrefix:"admin-import-audit-process"}),waitUntil:()=>{}});
 registerProspectLifecycleRoutes({...common,createActorClient:authorization=>createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}})});
 registerSalesInboxRoutes({app,authenticate,supabaseAdmin:db,getProfileForUser,canManageSalesOperations,uuidSchema:UUID_SCHEMA});
 registerSalesTaskRoutes({...common,uuidSchema:UUID_SCHEMA});
 registerLocalCustomerWorkspace({app,db,authenticate,rateLimit});
 const ownerOnly=(_req:any,_res:any,next:any)=>next();
 registerUnifiedCrmRoutes(app,{authenticate,superAdminOnly:ownerOnly,supabaseAdmin:db});
 registerPlatformSiteCmsRoutes(app,{supabaseAdmin:db,authenticate,superAdminOnly:ownerOnly,rateLimit,validateBody});
 registerPortfolioCmsRoutes(app,{supabaseAdmin:db,authenticate,superAdminOnly:ownerOnly,rateLimit});
 registerAdminCatalogueReadRoutes({app,authenticate,superAdminOnly:ownerOnly,supabaseAdmin:db,UUID_SCHEMA,validateBody,z,captureServerError:()=>{}});
 app.post("/api/owner-operations/agent/unbind",authenticate,rateLimit({windowMs:60_000,max:6,keyPrefix:"local-owner-agent-unbind"}),(req:any,res:any)=>{ownerOperations.clearOwner(req.user.id);return res.json({ok:true});});
 registerOwnerOperationsRoutes({app,supabaseAdmin:db,authenticate,superAdminOnly:ownerOnly,rateLimit,validateBody,onLocalAgentHeartbeat:(owner)=>ownerOperations.bindOwner(owner)});
 registerLocalSalesSprint({app,db,authenticate,rateLimit});
 registerLocalSprintTasks({app,db,authenticate,rateLimit});
 registerLocalSalesOperating({app,db,authenticate,rateLimit});
 registerLocalDemandWorkbench({app,authenticate,rateLimit});
 registerLocalRevenueOS({app,authenticate,rateLimit,generateDraft:async(model,brief,role)=>(await advanced.draft({model,brief,kind:role==='Marketing'?'social':'proposal'})).draft});
 registerLocalResources({app,authenticate,rateLimit,targetFor:(owner:string)=>activeGoal(loadRevenue(path.join(homedir(),".config","bennie-studio"),owner).rows,localDay().slice(0,7))});
 registerLocalSeoHealth({app,authenticate});
 registerLocalCustomerMail({app,db,authenticate,rateLimit,provider:sender});
 registerAdminLeadMutationRoutes({...common,canManageLeadInbox:profile=>profile?.role==="super_admin"&&profile?.status==="active",handleAccessError:res=>res.status(403).json({error:"Active owner account required."})});
 // The local operator may poll only their own explicitly requested design jobs.
 app.get("/api/jobs/:jobId",authenticate,async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!UUID_SCHEMA.safeParse(req.params.jobId).success)return res.status(400).json({error:"Invalid preview job."});
  try{
   const {data:job,error}=await db.from("async_jobs").select("id,status,result")
    .eq("id",req.params.jobId).eq("user_id",req.user.id).eq("job_type","website_audit").is("business_id",null)
    .contains("payload",{requestedBy:req.user.id,explicitPreviewInstruction:true,outreachAssetKind:"design"}).maybeSingle();
   if(error)throw error;
   if(!job)return res.status(404).json({error:"Preview job unavailable."});
   const result=job.status==="completed"?{previewUrl:job.result?.previewUrl,skipped:job.result?.skipped}:null;
   return res.json({id:job.id,status:job.status,result});
  }catch{return res.status(503).json({error:"Could not check preview progress."});}
 });
 registerSalesExecutionRoutes(common);
 registerSalesAdministrationRoutes(common);
 registerOutreachCompletionRoutes({app,db,authenticate,getProfileForUser,getStripe:blocked,rateLimit});
 registerCampaignManagementRoutes({app,db,authenticate,getProfileForUser,rateLimit,controller:automation});
 app.get("/api/local-operations/models",authenticate,async(_req,res)=>{try{return res.json({models:await advanced.models()});}catch{return res.status(503).json({error:"Local Ollama is not running or has no available models."});}});
 app.post("/api/local-operations/discover",authenticate,rateLimit({windowMs:60000,max:3,keyPrefix:"local-directory-research"}),async(req,res)=>{const body=validateBody(LocalDiscoveryInput,req,res);if(!body)return;try{return res.json(await advanced.discover(body));}catch{return res.status(422).json({error:"Directory research unavailable. Use a public permitted source page."});}});
 app.post("/api/local-operations/research",authenticate,rateLimit({windowMs:60000,max:3,keyPrefix:"local-technical-research"}),async(req,res)=>{const body=validateBody(LocalResearchInput,req,res);if(!body)return;try{return res.json(await advanced.research(body));}catch{return res.status(422).json({error:"Research failed. Check the public website address, worker resources and connectivity."});}});
 app.post("/api/local-operations/draft",authenticate,rateLimit({windowMs:60000,max:2,keyPrefix:"local-ai-draft"}),async(req,res)=>{const body=validateBody(LocalDraftInput,req,res);if(!body)return;try{return res.json(await advanced.draft(body));}catch{return res.status(422).json({error:"Local model unavailable, busy or failed. Check Ollama and installed models."});}});
 app.post("/api/local-operations/finance",authenticate,rateLimit({windowMs:60000,max:3,keyPrefix:"local-finance-export"}),async(req,res)=>{const body=validateBody(FinanceExportInput,req,res);if(!body)return;try{return res.json(await advanced.finance(body));}catch{return res.status(422).json({error:"Finance export failed. Check the date range and shared records."});}});
 app.post("/api/local-operations/screenshot",authenticate,rateLimit({windowMs:60000,max:2,keyPrefix:"local-screenshot"}),async(req,res)=>{const body=validateBody(LocalScreenshotInput,req,res);if(!body)return;try{const png=await documents.screenshot(body);return res.type("png").set("Content-Disposition","attachment; filename=website-static-capture.png").send(png);}catch{return res.status(422).json({error:"Static capture unavailable. Install the local Chromium runtime and verify the public site."});}});
 app.post("/api/local-operations/pdf",authenticate,rateLimit({windowMs:60000,max:4,keyPrefix:"local-pdf"}),async(req,res)=>{const body=validateBody(LocalPdfInput,req,res);if(!body)return;try{return res.type("pdf").set("Content-Disposition","attachment; filename=bennie-studio-draft.pdf").send(await documents.pdf(body));}catch{return res.status(422).json({error:"PDF generation unavailable. Install the local Chromium runtime."});}});
 app.get("/api/local-operations/status",authenticate,async(_req,res)=>{try{return res.json(await operations.status());}catch{return res.status(503).json({error:"Local operations unavailable."});}});
 app.post("/api/local-operations/control",authenticate,rateLimit({windowMs:60000,max:6,keyPrefix:"local-operations-control"}),async(req,res)=>{
 const body=validateBody(z.object({action:z.enum(["enable","pause","resume","return_online"]),confirm:z.literal("CHANGE LOCAL JOB ROUTING"),concurrency:z.number().int().min(1).max(2).optional(),pollSeconds:z.number().int().min(30).max(300).optional()}).strict(),req,res);if(!body)return;
 try{return res.json(await operations.configure(body));}catch{return res.status(409).json({error:"Apply the reviewed local operations migration first."});}
 });
 let running=false;
 app.get("/api/local-outreach/automation",authenticate,async(_req,res)=>{try{return res.json(await automation.status());}catch{return res.status(503).json({error:"Automation status unavailable"});}});
 app.post("/api/local-outreach/automation",authenticate,rateLimit({windowMs:60000,max:6,keyPrefix:"local-campaign-control"}),async(req,res)=>{
  const body=validateBody(z.object({action:z.enum(["enable","pause","resume","stop"]),confirm:z.literal("CHANGE LOCAL CAMPAIGN AUTOMATION"),mailbox:z.string().email().optional(),probeId:z.string().uuid().optional(),dailyLimit:z.number().int().min(1).max(20).optional()}).strict(),req,res);
  if(!body)return;try{return res.json(await automation.configure(body,(req as any).user.id));}catch(e){return res.status(409).json({error:e instanceof Error&&/^[A-Z0-9_]+$/.test(e.message)?e.message:"CAMPAIGN_CONTROL_UNAVAILABLE"});}
 });
 app.get("/api/local-outreach/status",authenticate,async(_req,res)=>{
  try{
   const mode=await salesExecutionMode(db);
   const queue=await localQueueSummary(db);
   let providerConfigured=false;try{await sender.check();providerConfigured=true;}catch{/* Report configuration, not credentials. */}
   return res.json({mode,queue,providerConfigured,running,location:"local"});
  }catch{return res.status(503).json({error:"Queue unavailable. Apply the reviewed queue rollout before operating."});}
 });
 app.post("/api/local-outreach/run",authenticate,rateLimit({windowMs:60000,max:2,keyPrefix:"local-outreach-worker-run"}),async(req,res)=>{
  const body=validateBody(z.object({confirm:z.literal("PROCESS APPROVED EMAILS"),includeApproved:z.boolean().default(false)}).strict(),req,res);
  if(!body)return;
  if(running)return res.status(409).json({error:"Worker already running."});
  running=true;
  try{
   if(await salesExecutionMode(db)!=="local")return res.status(409).json({error:"Local mode is not active."});
   await sender.check();
   const start=process.cpuUsage();
   const direct=await processLocalOutreach(db,sender.send,5);
   const approved=!direct.stopped&&body.includeApproved&&await salesExecutionMode(db)==="local"?await runSalesDelivery({db,send:sender.send,scope:"prospects",limit:5,stopOnSharedProviderFailure:true}):null;
   const cpu=process.cpuUsage(start);
   return res.json({direct,approved,localCpuMs:Math.round((cpu.user+cpu.system)/1000)});
  }catch{return res.status(503).json({error:"Execution stopped. Reconcile the queue and provider receipts before retrying."});}
  finally{running=false;}
 });
 app.use("/api",(_req,res)=>res.status(404).json({error:"Local endpoint not available."}));
 app.use(express.static(dist,{index:false,dotfiles:"deny"}));
 app.get("*",(_req,res)=>res.sendFile(html));
 app.use((_err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.status(500).json({error:"Local request failed."});});
 let continuity:ReturnType<typeof startLocalSnapshots>|undefined;
 let projectScheduler:ReturnType<typeof startLocalProjectDiscoveryScheduler>|undefined;
 const listener=app.listen(port,"127.0.0.1",()=>{continuity=startLocalSnapshots(path.join(homedir(),'.config','bennie-studio'));projectScheduler=startLocalProjectDiscoveryScheduler();automation.start();operations.start();ownerOperations.start();console.log("Bennie Business OS: "+origin);});
 listener.once('error',(err:NodeJS.ErrnoException)=>{console.error(err.code==='EADDRINUSE'?'LOCAL_PORT_IN_USE: stop the other local server, or configure a different private LOCAL_OUTREACH_PORT.':'LOCAL_WORKSPACE_LISTEN_FAILED');continuity?.stop();automation.close();operations.close();ownerOperations.close();process.exitCode=1;});
 let shuttingDown=false;
 const stop=()=>{if(shuttingDown)return;shuttingDown=true;continuity?.stop();projectScheduler?.stop();automation.close();operations.close();ownerOperations.close();listener.close();};
 for(const signal of ["SIGINT","SIGTERM",...(process.platform==="win32"?[]:["SIGHUP"])])process.on(signal,stop);
}
main().catch(e=>{console.error(e instanceof Error&&/^[A-Z0-9_]+$/.test(e.message)?e.message:"LOCAL_WORKSPACE_START_FAILED");process.exitCode=1;});
