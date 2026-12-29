import {parseWordPressArtifact,type WordPressArtifact} from "../src/lib/wordpressDelivery.js";
import {provisionApprovedWordPress} from "./nativeWordPressProvisioning.js";
import {createHmac,timingSafeEqual,randomUUID} from "node:crypto";
import Stripe from "stripe";
import {customProjectAgreementForProposal,customProjectStageAmount,type CustomPaymentStage} from "../src/lib/customProjectAgreement.js";
import {approvedPilot,quoteSignature,proposalExpired,collectedCheckout} from "./commercialProposal.js";
import {resolveIntegrationSecret} from "./runtimeIntegrationSecrets.js";

export const NATIVE_PROJECT_TYPE="native_custom_project";
type Mode="test"|"live";
type Receipt={sessionId:string;intentId:string;chargeId:string;settlementId:string;amountMinor:number;currency:"MYR"|"USD";recordedAt:string;settlementCurrency:string;gross:number;fee:number;net:number};
type Attempt={reservation:string;expiresAt:number;sessionId?:string;receipt?:Receipt};
type State={version:1;mode:Mode;quote:string;recipient:string;stage:"awaiting_payment"|"paid_initial"|"in_delivery"|"review"|"approved"|"handed_over"|"closed";initial?:Attempt;balance?:Attempt;review?:{evidence:string;at:string;wordpress?:WordPressArtifact};approval?:{at:string;reviewAt:string};handover?:{evidence:string;at:string};hold?:string};
type Context={db:any;secret:string;finance:(payload:Record<string,any>)=>Promise<any>;stripeClient?:(mode:Mode)=>Promise<Stripe>;env?:NodeJS.ProcessEnv};
const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>[k,canonical(v[k])])):v;
const email=(x:unknown)=>String(x||"").trim().toLowerCase();
const id=(x:any):string=>typeof x==="string"?x:String(x?.id||"");
const sign=(row:any,state:State,secret:string)=>createHmac("sha256",secret).update("native-project-state-v1:").update(JSON.stringify([row.id,canonical(state)])).digest("hex");
function matchesSignature(a:unknown,b:string){const x=Buffer.from(String(a||"")),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function fail(message:string):never{throw Error(message);}
export function nativeProjectAgreement(row:any,secret:string){
 const agreement=customProjectAgreementForProposal(row);
 if(!agreement||!secret||row.status!=="Accepted"||!approvedPilot(row,secret)||!row.config?.acceptance?.termsAcceptedAt||row.config.acceptance.quoteSignature!==quoteSignature(row,secret)||!email(row.accepted_email))return null;
 return agreement;
}
export function nativeProjectState(row:any,secret:string):State|null{
 const agreement=nativeProjectAgreement(row,secret);
 const stored=row.config?.nativeProject;
 if(!agreement||!stored?.state||!matchesSignature(stored.signature,sign(row,stored.state,secret)))return null;
 const state=stored.state as State;
 return state.version===1&&["test","live"].includes(state.mode)&&state.quote===quoteSignature(row,secret)&&state.recipient===email(row.accepted_email)?state:null;
}
export function nativeProjectView(row:any,secret:string){
 const state=nativeProjectState(row,secret);
 if(!state)return null;
 return {mode:state.mode,stage:state.stage,initialPaid:!!state.initial?.receipt,balancePaid:!!state.balance?.receipt,initialReady:!!state.initial?.sessionId&&!state.initial.receipt,balanceReady:!!state.balance?.sessionId&&!state.balance.receipt,hold:!!state.hold,customerApproved:!!state.approval,reviewEvidence:state.review?.evidence||null,reviewAt:state.review?.at||null,wordpressArtifact:state.review?.wordpress||null};
}
// The preview flag alone is not proof that preview uses an isolated database.
const STUDIO_PRODUCTION_REF="fxwjwnnqaczdhschqgef";
export function isolatedNativeTestDatabase(env:NodeJS.ProcessEnv=process.env):boolean{
 if(env.VERCEL_ENV==="production"||env.CUSTOM_PROJECT_ISOLATED_TEST_DB!=="true")return false;
 const ref=env.CUSTOM_PROJECT_TEST_DB_REF||"";
 if(!/^[a-z0-9]{20}$/.test(ref)||ref===STUDIO_PRODUCTION_REF)return false;
 try{
  const url=new URL(env.VITE_SUPABASE_URL||"");
  return url.protocol==="https:"&&url.hostname===ref+".supabase.co"&&!url.username&&!url.password&&!url.port&&url.pathname==="/"&&!url.search&&!url.hash;
 }catch{return false;}
}
export function nativeProjectMode(env:NodeJS.ProcessEnv=process.env):Mode|null{
 if(env.CUSTOM_PROJECT_PAYMENTS_MODE==="live"&&env.VERCEL_ENV==="production")return "live";
 if(env.CUSTOM_PROJECT_PAYMENTS_MODE==="test"&&isolatedNativeTestDatabase(env))return "test";
 return null;
}
async function stripeFor(ctx:Context,mode:Mode){
 const env=ctx.env||process.env;
 if(mode==="live"?env.VERCEL_ENV!=="production":!isolatedNativeTestDatabase(env))return fail("NATIVE_PROJECT_ENVIRONMENT_MISMATCH");
 const {data,error}=await ctx.db.rpc("native_project_guard_ready");
 if(error||data!==true)return fail("NATIVE_PROJECT_STATE_GUARD_NOT_READY");
 if(ctx.stripeClient)return ctx.stripeClient(mode);
 const db=ctx.db;
 const key=mode==="test"?process.env.STRIPE_TEST_SECRET_KEY:await resolveIntegrationSecret(db,"STRIPE_SECRET_KEY");
 if(!key||!new RegExp("^(sk|rk)_"+mode+"_").test(key))return fail("NATIVE_PROJECT_STRIPE_MODE_UNAVAILABLE");
 return new Stripe(key,{apiVersion:"2025-01-27.acacia" as any});
}
async function load(ctx:Context,column:"id"|"proposal_token",value:string){
 const {data,error}=await ctx.db.from("proposals").select("*").eq(column,value).maybeSingle();
 if(error||!data)return fail("NATIVE_PROJECT_NOT_FOUND");
 if(!nativeProjectAgreement(data,ctx.secret))return fail("NATIVE_PROJECT_AGREEMENT_INVALID");
 return data;
}
async function save(ctx:Context,row:any,state:State){
 const {data,error}=await ctx.db.from("proposals").update({config:{...row.config,nativeProject:{state,signature:sign(row,state,ctx.secret)}},updated_at:new Date(Math.max(Date.now(),Date.parse(row.updated_at||"")||0)+1).toISOString()}).eq("id",row.id).eq("updated_at",row.updated_at).select("*").maybeSingle();
 if(error||!data)return fail("NATIVE_PROJECT_CONCURRENT_UPDATE");
 return data;
}
function stageAmount(row:any,state:State,stage:CustomPaymentStage,secret:string){
 const agreement=nativeProjectAgreement(row,secret);
 if(!agreement||state.hold)return null;
 return customProjectStageAmount(agreement,stage,{initialVerified:!!state.initial?.receipt,customerApproved:state.stage==="approved"&&!!state.approval,balanceVerified:!!state.balance?.receipt});
}
function expectedAmount(row:any,stage:CustomPaymentStage,secret:string){
 const agreement=nativeProjectAgreement(row,secret);
 return agreement?(stage==="initial"?agreement.initialPaymentAmount:agreement.balanceDue):0;
}
export function nativeSessionMatches(row:any,state:State,stage:CustomPaymentStage,session:any,secret:string){
 const attempt=state[stage],amount=expectedAmount(row,stage,secret);
 return Boolean(attempt&&amount>0&&session.id===attempt.sessionId&&session.livemode===(state.mode==="live")&&session.mode==="payment"&&session.currency===nativeProjectAgreement(row,secret)?.currency.toLowerCase()&&session.amount_total===amount&&session.metadata?.type===NATIVE_PROJECT_TYPE&&session.metadata?.proposalId===row.id&&session.metadata?.paymentStage===stage&&session.metadata?.reservation===attempt.reservation&&session.metadata?.agreement===state.quote&&email(session.customer_details?.email||session.customer_email)===state.recipient);
}
async function verifiedReceipt(ctx:Context,row:any,state:State,stage:CustomPaymentStage,stripe:Stripe):Promise<Receipt>{
 const attempt=state[stage];
 if(!attempt?.sessionId)return fail("NATIVE_PROJECT_SESSION_MISSING");
 const session:any=await stripe.checkout.sessions.retrieve(attempt.sessionId,{expand:["payment_intent.latest_charge.balance_transaction"]});
 if(!nativeSessionMatches(row,state,stage,session,ctx.secret)||!collectedCheckout(session))return fail("NATIVE_PROJECT_PAYMENT_MISMATCH");
 const intent=session.payment_intent,charge=intent?.latest_charge,settlement=charge?.balance_transaction;
 if(!intent?.id||intent.status!=="succeeded"||intent.livemode!==session.livemode||intent.amount_received!==session.amount_total||intent.currency!==session.currency||!charge?.id||!charge.paid||charge.disputed||charge.amount_refunded!==0||charge.amount!==session.amount_total||charge.currency!==session.currency||!settlement?.id||id(settlement.source)!==charge.id||![settlement.amount,settlement.fee,settlement.net].every(Number.isSafeInteger)||settlement.amount-settlement.fee!==settlement.net)return fail("NATIVE_PROJECT_SETTLEMENT_UNVERIFIED");
 return {sessionId:session.id,intentId:intent.id,chargeId:charge.id,settlementId:settlement.id,amountMinor:session.amount_total,currency:session.currency.toUpperCase() as "MYR"|"USD",recordedAt:new Date().toISOString(),settlementCurrency:String(settlement.currency).toUpperCase(),gross:settlement.amount,fee:settlement.fee,net:settlement.net};
}
async function verifyRecorded(ctx:Context,row:any,state:State,stage:CustomPaymentStage,stripe:Stripe){
 const stored=state[stage]?.receipt;
 if(!stored)return fail("NATIVE_PROJECT_RECEIPT_MISSING");
 const receipt=await verifiedReceipt(ctx,row,state,stage,stripe);
 if(stored.sessionId!==receipt.sessionId||stored.intentId!==receipt.intentId||stored.chargeId!==receipt.chargeId||stored.settlementId!==receipt.settlementId||stored.amountMinor!==receipt.amountMinor)return fail("NATIVE_PROJECT_RECEIPT_CHANGED");
 return stored;
}
async function initialState(ctx:Context,row:any,mode:Mode){
 if(row.config?.nativeProject)return nativeProjectState(row,ctx.secret)||fail("NATIVE_PROJECT_STATE_INVALID");
 if(row.checkout_url||row.config?.checkoutSessionId||row.config?.payment)return fail("NATIVE_PROJECT_LEGACY_PAYMENT_REVIEW");
 if(proposalExpired(row))return fail("NATIVE_PROJECT_QUOTE_EXPIRED");
 const state:State={version:1,mode,quote:quoteSignature(row,ctx.secret),recipient:email(row.accepted_email),stage:"awaiting_payment"};
 return state;
}
export async function createNativeProjectCheckout(ctx:Context,row:any,stage:CustomPaymentStage,appUrl:string,mode:Mode){
 let state=await initialState(ctx,row,mode);
 if(state.mode!==mode||!stageAmount(row,state,stage,ctx.secret))return fail("NATIVE_PROJECT_STAGE_UNAVAILABLE");
 if(stage==="initial"&&proposalExpired(row))return fail("NATIVE_PROJECT_QUOTE_EXPIRED");
 const stripe=await stripeFor(ctx,mode);
 if(!row.config?.nativeProject){const {data:lead,error}=await ctx.db.from("leads").select("email").eq("id",row.lead_id).maybeSingle();if(error||!lead||email(lead.email)!==state.recipient)return fail("NATIVE_PROJECT_RECIPIENT_MISMATCH");}
 if(stage==="balance")await verifyRecorded(ctx,row,state,"initial",stripe);
 let attempt=state[stage];
 if(attempt?.sessionId){
  const existing=await stripe.checkout.sessions.retrieve(attempt.sessionId);
  if(!nativeSessionMatches(row,state,stage,existing,ctx.secret))return fail("NATIVE_PROJECT_SESSION_MISMATCH");
  if(existing.status==="open"&&existing.url)return {url:existing.url,reused:true};
  if(existing.status!=="expired"||existing.payment_status==="paid")return fail("NATIVE_PROJECT_RECONCILIATION_REQUIRED");
  attempt=undefined;
 }
 if(!attempt){
  attempt={reservation:randomUUID(),expiresAt:Math.floor(Date.now()/1000)+2*3600};
  state={...state,[stage]:attempt};
  row=await save(ctx,row,state);
 }
 // Keep the persisted reservation on network errors. Never blindly create a second attempt.
 if(attempt.expiresAt<Math.floor(Date.now()/1000)+31*60)return fail("NATIVE_PROJECT_RESERVATION_REVIEW");
 const amount=stageAmount(row,state,stage,ctx.secret);
 if(!amount)return fail("NATIVE_PROJECT_STAGE_UNAVAILABLE");
 const metadata={type:NATIVE_PROJECT_TYPE,proposalId:row.id,paymentStage:stage,reservation:attempt.reservation,agreement:state.quote};
 const back=appUrl+"/proposal/"+row.proposal_token;
 const session=await stripe.checkout.sessions.create({mode:"payment",customer_email:state.recipient,payment_method_types:["card"],line_items:[{price_data:{currency:customProjectAgreementForProposal(row)!.currency.toLowerCase(),product_data:{name:row.package_name+(stage==="balance"?" — final balance":" — initial payment")},unit_amount:amount},quantity:1}],expires_at:attempt.expiresAt,success_url:back+"?payment=returned",cancel_url:back,metadata,payment_intent_data:{metadata}},{idempotencyKey:"native-project-"+attempt.reservation});
 const next={...state,[stage]:{...attempt,sessionId:session.id}};
 if(!session.url||!nativeSessionMatches(row,next,stage,session,ctx.secret))return fail("NATIVE_PROJECT_SESSION_MISMATCH");
 await save(ctx,row,next);
 return {url:session.url,reused:false};
}
async function syncInitialLead(ctx:Context,row:any,state:State){
 if(state.mode!=="live"||state.stage!=="paid_initial"||!row.lead_id)return;
 const {error}=await ctx.db.from("leads").update({status:"won",automation_next_action:"Verify custom project scope and begin delivery",next_follow_up_at:new Date().toISOString()}).eq("id",row.lead_id).eq("status","proposal");
 if(error)throw error;
}
export async function recordNativeProjectPayment(ctx:Context,event:any,merchantScoped=false):Promise<boolean>{
 const obj=event.data?.object;
 if(obj?.metadata?.type!==NATIVE_PROJECT_TYPE)return false;
 if(merchantScoped||event.account)return fail("NATIVE_PROJECT_MERCHANT_SCOPE");
 if(!["checkout.session.completed","checkout.session.async_payment_succeeded","charge.refunded"].includes(event.type))return true;
 const stage=obj.metadata.paymentStage;
 if(stage!=="initial"&&stage!=="balance")return fail("NATIVE_PROJECT_STAGE_INVALID");
 const row=await load(ctx,"id",obj.metadata.proposalId);
 const state=nativeProjectState(row,ctx.secret);
 if(!state||event.livemode!==(state.mode==="live"))return fail("NATIVE_PROJECT_STATE_INVALID");
 const stripe=await stripeFor(ctx,state.mode);
 if(event.type==="charge.refunded"){
  const charge=await stripe.charges.retrieve(obj.id);
  if(state[stage]?.receipt?.chargeId!==charge.id||charge.currency!==state[stage]?.receipt?.currency.toLowerCase()||charge.livemode!==event.livemode||!charge.amount_refunded)return fail("NATIVE_PROJECT_REFUND_MISMATCH");
  const refunds=await stripe.refunds.list({charge:charge.id,limit:100});
  if(refunds.has_more)return fail("NATIVE_PROJECT_REFUND_REVIEW");
  if(state.mode==="live")for(const refund of refunds.data.filter(x=>x.status==="succeeded")){
   await ctx.finance({business_id:null,source_type:"STRIPE_REFUND",source_id:refund.id,source_event_id:event.id,stripe_charge_id:charge.id,transaction_type:"refund",transaction_date:new Date(refund.created*1000).toISOString(),description:"Custom project refund",currency:refund.currency,amount:refund.amount/100,payment_method:"stripe",payment_processor:"stripe",status:"posted",category:"Refunds",metadata:{proposalId:row.id,paymentStage:stage}});
  }
  if(!state.hold)await save(ctx,row,{...state,hold:"refund_review"});
  return true;
 }
 if(!collectedCheckout(obj))return true;
 if(!nativeSessionMatches(row,state,stage,obj,ctx.secret))return fail("NATIVE_PROJECT_EVENT_MISMATCH");
 if(state[stage]?.receipt){if(stage==="initial")await syncInitialLead(ctx,row,state);return true;} // signed receipt is written only after finance succeeds
 if(!stageAmount(row,state,stage,ctx.secret))return fail("NATIVE_PROJECT_STAGE_UNAVAILABLE");
 if(stage==="balance")await verifyRecorded(ctx,row,state,"initial",stripe);
 const receipt=await verifiedReceipt(ctx,row,state,stage,stripe);
 if(state.mode==="live"){
  await ctx.finance({business_id:null,source_type:"STRIPE_PAYMENT",source_id:receipt.sessionId,source_event_id:event.id,stripe_payment_intent_id:receipt.intentId,stripe_charge_id:receipt.chargeId,stripe_balance_transaction_id:receipt.settlementId,stripe_fee_amount:receipt.fee/100,stripe_fee_currency:receipt.settlementCurrency,settlement_currency:receipt.settlementCurrency,net_amount:receipt.net/100,transaction_type:"income",transaction_date:new Date(event.created*1000).toISOString(),description:"Custom project "+stage+" payment",counterparty:state.recipient,currency:receipt.currency,amount:receipt.amountMinor/100,payment_method:"stripe_checkout",payment_processor:"stripe",status:"posted",category:"Website services",metadata:{proposalId:row.id,paymentStage:stage,settlementGrossMinor:receipt.gross,settlementNetMinor:receipt.net}});
 }
 const next:State={...state,[stage]:{...state[stage]!,receipt},stage:stage==="initial"?"paid_initial":state.stage};
 await save(ctx,row,next);
 if(stage==="initial")await syncInitialLead(ctx,row,next);
 return true;
}
export async function advanceNativeProject(ctx:Context,row:any,next:string,evidence:string,wordpress?:unknown){
 const state=nativeProjectState(row,ctx.secret);
 if(!state||state.hold||evidence.trim().length<10||evidence.length>1500)return fail("NATIVE_PROJECT_TRANSITION_INVALID");
 const allowed:Record<string,string[]>={paid_initial:["in_delivery"],in_delivery:["review"],review:["in_delivery"],approved:["handed_over"],handed_over:["closed"]};
 if(!allowed[state.stage]?.includes(next))return fail("NATIVE_PROJECT_TRANSITION_INVALID");
 const stripe=await stripeFor(ctx,state.mode);
 await verifyRecorded(ctx,row,state,"initial",stripe);
 const agreement=nativeProjectAgreement(row,ctx.secret)!;
 if((next==="handed_over"||next==="closed")&&agreement.balanceDue>0)await verifyRecorded(ctx,row,state,"balance",stripe);
 if((next==="handed_over"||next==="closed")&&!state.approval)return fail("NATIVE_PROJECT_APPROVAL_REQUIRED");
 const at=new Date().toISOString();
 const updated:State={...state,stage:next as State["stage"]};
 if(next==="review"){
  const artifact=wordpress===undefined?null:parseWordPressArtifact(wordpress);
  if(wordpress!==undefined&&!artifact)return fail("WP_APPROVAL_ARTIFACT_INVALID");
  if(artifact){
   const {data:build,error:buildError}=await ctx.db.from("custom_project_builds")
    .select("theme_slug,artifact_sha256,plan")
    .eq("proposal_id",row.id).eq("artifact_sha256",artifact.sha256).maybeSingle();
   if(buildError)return fail("WP_APPROVAL_BUILD_LOOKUP_FAILED");
   if(build){
    const expectedBuilder=build.plan?.builderMode==="elementor_pro"?"elementor_pro":"gutenberg";
    const expectedPages=Array.isArray(build.plan?.pages)?build.plan.pages.length:undefined;
    if(build.theme_slug!==artifact.themeSlug||artifact.builderMode!==expectedBuilder)return fail("WP_APPROVAL_BUILDER_MISMATCH");
    if(artifact.pageCount!==undefined&&expectedPages!==artifact.pageCount)return fail("WP_APPROVAL_PAGE_COUNT_MISMATCH");
   }
  }
  updated.review={evidence:evidence.trim(),at,...(artifact?{wordpress:artifact}:{})};
 }
 if((next==="handed_over"||next==="closed")&&state.review?.wordpress){
  const {data,error}=await ctx.db.from("native_wordpress_deployments").select("status,review_at,artifact_sha256,site_url,theme_slug").eq("proposal_id",row.id).maybeSingle();
  const a=state.review.wordpress;
  if(error||data?.status!=="verified"||data.review_at!==state.review.at||data.artifact_sha256!==a.sha256||data.site_url!==a.siteUrl||data.theme_slug!==a.themeSlug)return fail("WP_VERIFIED_DEPLOYMENT_REQUIRED");
 }
 if(next==="handed_over")updated.handover={evidence:evidence.trim(),at};
 if(next==="in_delivery"){delete updated.review;delete updated.approval;}
 return save(ctx,row,updated);
}
export async function approveNativeProjectReview(ctx:Context,row:any,recipient:string,expectedReviewAt?:string){
 const state=nativeProjectState(row,ctx.secret);
 if(!state||state.hold||state.stage!=="review"||!state.review||state.recipient!==email(recipient)||(expectedReviewAt!==undefined&&state.review.at!==expectedReviewAt))return fail("NATIVE_PROJECT_APPROVAL_INVALID");
 await verifyRecorded(ctx,row,state,"initial",await stripeFor(ctx,state.mode));
 return save(ctx,row,{...state,stage:"approved",approval:{at:new Date().toISOString(),reviewAt:state.review.at}});
}
type RouteDeps={app:any;supabaseAdmin:any;authenticate:any;superAdminOnly:any;rateLimit:any;previewClaimSecret:()=>string;getPilotRelease:(db:any,id:string,secret:string)=>Promise<any>;publicAppUrl:()=>string;uuidSchema:any;emailSchema:any;insertFinanceTransaction:Context["finance"]};
export function registerNativeProjectRoutes(d:RouteDeps){
 const context=():Context=>({db:d.supabaseAdmin,secret:d.previewClaimSecret(),finance:d.insertFinanceTransaction});
 const valid=(v:unknown)=>d.uuidSchema.safeParse(v).success;
 const error=(res:any)=>res.status(409).json({error:"Custom project operation could not be verified. Check payment release, agreement and project status."});
 const limiter=(keyPrefix:string)=>d.rateLimit({windowMs:60000,max:12,keyPrefix});
 d.app.post("/api/admin/custom-projects/:id/checkout",d.authenticate,d.superAdminOnly,limiter("native-project-checkout"),async(req:any,res:any)=>{
  if(!valid(req.params.id)||req.body?.confirm!==true||!["initial","balance"].includes(req.body?.stage))return res.status(400).json({error:"Explicit project and payment stage confirmation required"});
  const mode=nativeProjectMode();
  if(!mode)return res.status(503).json({error:"Native project payments are not enabled for this environment"});
  try{
   const ctx=context(),row=await load(ctx,"id",req.params.id);
   const release=await d.getPilotRelease(ctx.db,"custom-wordpress",ctx.secret);
   if(!release?.enabled||release.approvedAt!==row.config.releaseApprovedAt)return error(res);
   const result=await createNativeProjectCheckout(ctx,row,req.body.stage,d.publicAppUrl(),mode);
   return res.json({success:true,reused:result.reused});
  }catch{return error(res);}
 });
 d.app.post("/api/admin/custom-projects/:id/advance",d.authenticate,d.superAdminOnly,limiter("native-project-advance"),async(req:any,res:any)=>{
  if(!valid(req.params.id)||typeof req.body?.stage!=="string"||typeof req.body?.evidence!=="string")return res.status(400).json({error:"Project, stage and evidence required"});
  try{const ctx=context();const row=await advanceNativeProject(ctx,await load(ctx,"id",req.params.id),req.body.stage,req.body.evidence,req.body.wordpress);return res.json({project:nativeProjectView(row,ctx.secret)});}catch{return error(res);}
 });
 d.app.get("/api/admin/custom-projects/:id/wordpress",d.authenticate,d.superAdminOnly,limiter("native-wp-status"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!valid(req.params.id))return res.status(400).json({error:"Invalid project"});
  const {data,error:dbError}=await d.supabaseAdmin.from("native_wordpress_deployments").select("status,site_url,theme_slug,artifact_sha256,result,updated_at").eq("proposal_id",req.params.id).maybeSingle();
  if(dbError)return res.status(503).json({error:"Deployment status unavailable"});
  return res.json({deployment:data});
 });
 d.app.post("/api/admin/custom-projects/:id/wordpress",d.authenticate,d.superAdminOnly,limiter("native-wp-provision"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!valid(req.params.id))return res.status(400).json({error:"Invalid project"});
  if(process.env.WORDPRESS_PROVISIONING_ENABLED!=="true")return res.status(503).json({error:"WordPress deployment is not enabled for this environment"});
  try{
   const ctx=context(),row=await load(ctx,"id",req.params.id),state=nativeProjectState(row,ctx.secret);
   const artifact=state?.review?.wordpress;
   if(!state||state.hold||state.stage!=="approved"||!state.approval||state.approval.reviewAt!==state.review?.at||!artifact)return error(res);
   const assertApproved=async()=>{
    const current=await load(ctx,"id",row.id),currentState=nativeProjectState(current,ctx.secret);
    if(!currentState||currentState.hold||currentState.stage!=="approved"||currentState.approval?.reviewAt!==state.review?.at||currentState.review?.at!==state.review?.at||JSON.stringify(currentState.review?.wordpress)!==JSON.stringify(artifact))throw Error("WP_APPROVAL_CHANGED");
    const stripe=await stripeFor(ctx,currentState.mode);
    await verifyRecorded(ctx,current,currentState,"initial",stripe);
    if(nativeProjectAgreement(current,ctx.secret)!.balanceDue>0)await verifyRecorded(ctx,current,currentState,"balance",stripe);
   };
   const result=await provisionApprovedWordPress({db:ctx.db,proposalId:row.id,artifact,reviewAt:state.review!.at,assertApproved},req.body);
   return res.json({success:true,deployment:result});
  }catch(e:any){const code=String(e?.message||"");return res.status(409).json({error:/^WP_[A-Z_]+$/.test(code)?code:"WordPress deployment could not be verified. Review payment, approval and destination."});}
 });
 d.app.post("/api/public/custom-projects/:token/checkout",limiter("native-project-customer-checkout"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!valid(req.params.token)||!d.emailSchema.safeParse(req.body?.email).success||!["initial","balance"].includes(req.body?.stage))return res.status(400).json({error:"Email and payment stage required"});
  try{
   const ctx=context(),row=await load(ctx,"proposal_token",req.params.token),state=nativeProjectState(row,ctx.secret);
   const stage=req.body.stage as CustomPaymentStage;
   const mode=nativeProjectMode();
   if(!state||state.mode!==mode||state.recipient!==email(req.body.email)||!stageAmount(row,state,stage,ctx.secret)||!state[stage]?.sessionId)return error(res);
   if(stage==="initial"&&proposalExpired(row))return error(res);
   const release=await d.getPilotRelease(ctx.db,"custom-wordpress",ctx.secret);
   if(!release?.enabled||release.approvedAt!==row.config.releaseApprovedAt)return error(res);
   const stripe=await stripeFor(ctx,state.mode);
   if(stage==="balance")await verifyRecorded(ctx,row,state,"initial",stripe);
   const session=await stripe.checkout.sessions.retrieve(state[stage]!.sessionId!);
   if(!nativeSessionMatches(row,state,stage,session,ctx.secret)||session.status!=="open"||!session.url)return error(res);
   return res.json({checkoutUrl:session.url});
  }catch{return error(res);}
 });
 d.app.post("/api/public/custom-projects/:token/approve",limiter("native-project-customer-approval"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!valid(req.params.token)||req.body?.confirm!==true||typeof req.body?.reviewAt!=="string"||!d.emailSchema.safeParse(req.body?.email).success)return res.status(400).json({error:"Email, exact review timestamp and explicit approval required"});
  try{const ctx=context();const row=await approveNativeProjectReview(ctx,await load(ctx,"proposal_token",req.params.token),req.body.email,req.body.reviewAt);return res.json({project:nativeProjectView(row,ctx.secret)});}catch{return error(res);}
 });
}
