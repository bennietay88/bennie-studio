import {isProductionConfigProfile} from "./appConfigProfile.js";
import {hasAal2Session} from "./authMfa.js";
import type { Application } from "express";

export const integrationKeys=["STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","RESEND_WEBHOOK_SECRET","HOSTINGER_MAIL_WEBHOOK_SECRET","HOSTINGER_MAIL_API_TOKEN","RESEND_RECEIVING_API_KEY"] as const;
export type IntegrationKey=typeof integrationKeys[number];
type Store={from:(table:string)=>any;rpc:(name:string,args:any)=>any};
export function validIntegrationSecret(key:IntegrationKey,value:unknown):value is string {
  if(typeof value!=="string"||value.length<10||value.length>4096||/\s|TODO|PLACEHOLDER|YOUR_/i.test(value))return false;
  if(key==="STRIPE_SECRET_KEY")return /^(sk|rk)_live_/.test(value);
  if(key==="STRIPE_WEBHOOK_SECRET"||key==="RESEND_WEBHOOK_SECRET")return value.startsWith("whsec_");
  if(key==="RESEND_RECEIVING_API_KEY")return value.startsWith("re_");
  return true;
}
export async function resolveIntegrationSecret(db:Store,key:IntegrationKey,env:NodeJS.ProcessEnv=process.env):Promise<string|undefined>{
  const fallback=env[key]?.trim()||undefined;
  if(!isProductionConfigProfile(env))return fallback;
  try{
    const {data,error}=await db.rpc("get_app_integration_secret",{p_key:key});
    if(!error&&validIntegrationSecret(key,data))return data;
  }catch{/* Existing deployment fallback; no secret logging. */}
  return fallback;
}
export type HostingerMailTokenVerification =
  | { ok: true; status: 200; mailboxCount: number }
  | { ok: false; status: number; reason: "provider_rejected" | "empty_mailbox_scope" | "unexpected_response" | "network_error" };

export async function verifyHostingerMailApiToken(
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<HostingerMailTokenVerification> {
  try {
    const response = await fetcher("https://api.mail.hostinger.com/api/v1/me", {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, status: response.status, reason: "provider_rejected" };
    const payload = await response.json().catch(() => null) as { data?: { mailboxes?: unknown[] } } | null;
    if (!Array.isArray(payload?.data?.mailboxes)) {
      return { ok: false, status: 502, reason: "unexpected_response" };
    }
    if (payload.data.mailboxes.length === 0) {
      return { ok: false, status: 403, reason: "empty_mailbox_scope" };
    }
    return { ok: true, status: 200, mailboxCount: payload.data.mailboxes.length };
  } catch {
    return { ok: false, status: 0, reason: "network_error" };
  }
}

export function sameStripeAccount(current:string,candidate:string){return /^acct_[A-Za-z0-9]+$/.test(current)&&current===candidate;}

// Temporary, narrowly scoped exception: allow a signed-in Super Admin to save
// the Hostinger Mail API token without AAL2 so mailbox connectivity can be restored.
// All other credential actions continue to require a recent AAL2 session.
export function requiresAal2ForIntegrationSecretWrite(key:IntegrationKey,action:unknown){
  return !(key==="HOSTINGER_MAIL_API_TOKEN"&&action==="rotate");
}
async function stripeAccount(key:string){
  // Stripe GET /v1/account returns the account associated with the supplied key.
  const response=await fetch("https://api.stripe.com/v1/account",{headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error("Stripe account probe rejected");
  const account=await response.json() as {id?:unknown;object?:unknown};
  if(account.object!=="account"||typeof account.id!=="string"||!/^acct_[A-Za-z0-9]+$/.test(account.id))throw Error("Stripe account identity unavailable");
  return account.id;
}

export function registerIntegrationSecretRoutes(app:Application,{authenticate,superAdminOnly,supabaseAdmin,rateLimit}:{authenticate:any;superAdminOnly:any;supabaseAdmin:Store;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>any}){
  const prefix="/api/admin/environment-manager/integrations";
  app.get(prefix,authenticate,superAdminOnly,async(_req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(!isProductionConfigProfile())return res.json({production:false,rows:[]});
    try{
      const {data,error}=await supabaseAdmin.from("app_integration_secret_registry").select("key,enabled,updated_at");
      if(error)throw Error("Registry unavailable");
      return res.json({production:true,rows:integrationKeys.map(key=>{const r=(data??[]).find((v:any)=>v.key===key);return {key,enabled:r?.enabled===true,stored:Boolean(r),updatedAt:r?.updated_at??null,fallbackConfigured:validIntegrationSecret(key,process.env[key]?.trim())};})});
    }catch{return res.status(503).json({error:"Integration registry unavailable."});}
  });
  app.put(prefix+"/:key",authenticate,superAdminOnly,rateLimit({windowMs:60000,max:6,keyPrefix:"integration-credential-write"}),async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    const key=String(req.params.key) as IntegrationKey;
    if(!integrationKeys.includes(key)||req.body?.confirmKey!==key)return res.status(400).json({error:"Confirm the exact credential name."});
    const action=req.body?.action;
    if(!["adopt","rotate","reset","activate","verify"].includes(action))return res.status(400).json({error:"Invalid operation."});
    if(!isProductionConfigProfile()||(requiresAal2ForIntegrationSecretWrite(key,action)&&!hasAal2Session(req)))return res.status(403).json({error:"Production super-admin MFA (AAL2) required."});
    // Webhook rotation changes a provider-side signing contract. Only adopt the
    // existing working credential; coordinate rotation in the provider first.
    if(action==="rotate"&&!["STRIPE_SECRET_KEY","HOSTINGER_MAIL_API_TOKEN"].includes(key))return res.status(400).json({error:"Rotate this credential with its provider first; then store the replacement value."});
    let value:unknown=action==="reset"?null:action==="adopt"?process.env[key]?.trim():action==="rotate"?req.body?.secret:null;
    if(action==="verify"){
      if(key==="HOSTINGER_MAIL_API_TOKEN"){
        try{
          const current=await resolveIntegrationSecret(supabaseAdmin,key);
          if(!validIntegrationSecret(key,current))return res.status(400).json({error:"No usable Hostinger Mail API token."});
          const checked=await verifyHostingerMailApiToken(current);
          if(checked.ok===false){
            if(checked.reason==="provider_rejected"&&checked.status===401)return res.status(409).json({error:"Hostinger returned HTTP 401. This is not a valid Agentic Mail API token. Create it in Emails → Mailboxes → Agentic Mail → API access; the general hPanel Dev tools API token will not work."});
            if(checked.reason==="provider_rejected"&&checked.status===403||checked.reason==="empty_mailbox_scope")return res.status(409).json({error:"This Agentic Mail API token has no mailbox access. Select hello@bennietay.com (or All mailboxes) and enable Mail API permissions."});
            if(checked.reason==="unexpected_response")return res.status(503).json({error:"Hostinger returned an unexpected Mail API account response."});
            return res.status(503).json({error:"Hostinger Mail API could not be reached to verify this token."});
          }
          return res.json({ok:true,mailboxCount:checked.mailboxCount});
        }catch{return res.status(503).json({error:"Hostinger Mail API access could not be verified."});}
      }
      if(key!=="STRIPE_SECRET_KEY")return res.status(400).json({error:"Verify webhook delivery in the provider dashboard; no generic signature probe is available."});
      try{const current=await resolveIntegrationSecret(supabaseAdmin,key);if(!validIntegrationSecret(key,current))return res.status(400).json({error:"No usable live Stripe credential."});await stripeAccount(current);return res.json({ok:true,accountVerified:true});}catch{return res.status(503).json({error:"Stripe account access could not be verified."});}
    }
    if(action==="activate"){
      try{const {data,error}=await supabaseAdmin.rpc("get_stored_app_integration_secret",{p_key:key});if(error)throw Error("Unavailable");value=data;}catch{return res.status(503).json({error:"Stored credential is unavailable."});}
      if(key!=="STRIPE_SECRET_KEY"&&(!validIntegrationSecret(key,value)||value!==process.env[key]?.trim()))return res.status(409).json({error:"For webhook and receiving credentials, configure and verify the same value in the destination deployment before enabling the restored record."});
    }
    if(action!=="reset"&&!validIntegrationSecret(key,value))return res.status(400).json({error:"A valid production credential is required."});
    if(key==="HOSTINGER_MAIL_API_TOKEN"&&action==="rotate"){
      const checked=await verifyHostingerMailApiToken(String(value||""));
      if(checked.ok===false){
        if(checked.reason==="provider_rejected"&&checked.status===401)return res.status(409).json({error:"Hostinger returned HTTP 401. No token was saved. Create an Agentic Mail API token in Emails → Mailboxes → Agentic Mail → API access; the general hPanel Dev tools API token will not work."});
        if(checked.reason==="provider_rejected"&&checked.status===403||checked.reason==="empty_mailbox_scope")return res.status(409).json({error:"This token has no mailbox access. No token was saved. Select hello@bennietay.com (or All mailboxes) and enable Mail API permissions."});
        if(checked.reason==="unexpected_response")return res.status(503).json({error:"Hostinger returned an unexpected Mail API account response. No token was saved."});
        return res.status(503).json({error:"Hostinger Mail API could not be reached to verify this token. No token was saved."});
      }
    }
    if(action==="reset"&&!validIntegrationSecret(key,process.env[key]?.trim()))return res.status(409).json({error:"No valid deployment fallback exists."});
    try{
      if(key==="STRIPE_SECRET_KEY"){
        const current=await resolveIntegrationSecret(supabaseAdmin,key);
        const candidate=action==="reset"?process.env[key]?.trim():value;
        if(!validIntegrationSecret(key,current)||!validIntegrationSecret(key,candidate))return res.status(409).json({error:"A working live Stripe reference credential is required."});
        const [a,b]=await Promise.all([stripeAccount(current),stripeAccount(candidate)]);
        if(!sameStripeAccount(a,b))return res.status(409).json({error:"Stripe account mismatch. No change was made."});
      }
      const {error}=await supabaseAdmin.rpc("set_app_integration_secret",{p_key:key,p_secret:value,p_actor:req.user.id,p_enabled:action!=="reset"});
      if(error)throw Error("Registry update failed");
      return res.json({ok:true,accountVerified:key==="STRIPE_SECRET_KEY"});
    }catch{return res.status(503).json({error:"Credential update or verification failed. Check the provider before retrying."});}
  });
}
