import {isProductionConfigProfile} from "./appConfigProfile.js";
import { createCipheriv,createDecipheriv,randomBytes,scrypt } from "node:crypto";
import type { Application } from "express";
import { z } from "zod";
import { aiSecretKeys,validAiSecret } from "./runtimeAiSecrets.js";
import { integrationKeys,validIntegrationSecret,type IntegrationKey } from "./runtimeIntegrationSecrets.js";
import { isManagedRuntimeKey,validEmailConfig } from "./environmentManager.js";

type Entry={key:string;kind:"ai"|"integration"|"setting";value:string};
type Store={from:(table:string)=>any;rpc:(name:string,args:any)=>any};
const aad=Buffer.from("bennie-studio:portable-config:1:production");
const envelopeSchema=z.object({format:z.literal("bennie-config-v1"),salt:z.string().regex(/^[A-Za-z0-9+/=]+$/).max(32),iv:z.string().regex(/^[A-Za-z0-9+/=]+$/).max(20),tag:z.string().regex(/^[A-Za-z0-9+/=]+$/).max(24),ciphertext:z.string().regex(/^[A-Za-z0-9+/=]+$/).max(70000)}).strict();
const passSchema=z.string().min(20).max(256);
const payloadSchema=z.object({application:z.literal("bennie-studio"),environment:z.literal("production"),entries:z.array(z.object({key:z.string().max(80),kind:z.enum(["ai","integration","setting"]),value:z.string().max(4096)}).strict()).min(1).max(9)}).strict();
function derive(passphrase:string,salt:Buffer):Promise<Buffer>{
  return new Promise((resolve,reject)=>scrypt(passphrase,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024},(err,key)=>err?reject(err):resolve(key)));
}
export function validateBackupEntries(entries:Entry[]){
  const seen=new Set<string>();
  if(!entries.length||entries.length>9)throw Error("Invalid backup");
  for(const row of entries){
    if(seen.has(row.key))throw Error("Duplicate entry");
    seen.add(row.key);
    const valid=row.kind==="setting"?isManagedRuntimeKey(row.key)&&validEmailConfig(row.value):row.kind==="ai"?(aiSecretKeys as readonly string[]).includes(row.key)&&validAiSecret(row.value):(integrationKeys as readonly string[]).includes(row.key)&&validIntegrationSecret(row.key as IntegrationKey,row.value);
    if(!valid)throw Error("Unsupported or invalid entry");
  }
  return entries;
}
export async function sealConfig(entries:Entry[],passphrase:string){
  passSchema.parse(passphrase);
  const payload=payloadSchema.parse({application:"bennie-studio",environment:"production",entries:validateBackupEntries(entries)});
  const salt=randomBytes(16),iv=randomBytes(12),key=await derive(passphrase,salt);
  try{
    const cipher=createCipheriv("aes-256-gcm",key,iv);
    cipher.setAAD(aad);
    const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),"utf8"),cipher.final()]);
    return {format:"bennie-config-v1",salt:salt.toString("base64"),iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),ciphertext:encrypted.toString("base64")};
  }finally{key.fill(0);}
}
export async function openConfig(envelope:unknown,passphrase:string){
  passSchema.parse(passphrase);
  const e=envelopeSchema.parse(envelope);
  const salt=Buffer.from(e.salt,"base64"),iv=Buffer.from(e.iv,"base64"),tag=Buffer.from(e.tag,"base64");
  if(salt.length!==16||iv.length!==12||tag.length!==16)throw Error("Invalid encrypted backup");
  const key=await derive(passphrase,salt);
  let plaintext:Buffer|undefined;
  try{
    const decipher=createDecipheriv("aes-256-gcm",key,iv);decipher.setAAD(aad);decipher.setAuthTag(tag);
    plaintext=Buffer.concat([decipher.update(Buffer.from(e.ciphertext,"base64")),decipher.final()]);
    return validateBackupEntries(payloadSchema.parse(JSON.parse(plaintext.toString("utf8"))).entries);
  }finally{key.fill(0);plaintext?.fill(0);}
}
function hasMfa(req:any){
  try{const token=String(req.headers.authorization).split(" ")[1];const c=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));return c.aal==="aal2"&&c.sub===req.user.id;}catch{return false;}
}
async function existingKeys(db:Store){
  const results=await Promise.all([db.from("app_ai_secret_registry").select("key"),db.from("app_integration_secret_registry").select("key"),db.from("app_runtime_config").select("key").eq("application","bennie-studio").eq("environment","production")]);
  if(results.some(r=>r.error))throw Error("Inventory unavailable");
  return new Set<string>(results.flatMap(r=>(r.data??[]).map((x:any)=>x.key)));
}
async function loadManagedEntries(db:Store){
  const [settings,ai,integrations]=await Promise.all([db.from("app_runtime_config").select("key,value").eq("application","bennie-studio").eq("environment","production"),db.from("app_ai_secret_registry").select("key").eq("enabled",true),db.from("app_integration_secret_registry").select("key").eq("enabled",true)]);
  if(settings.error||ai.error||integrations.error)throw Error("Configuration store unavailable");
  const entries:Entry[]=(settings.data??[]).map((r:any)=>({key:r.key,kind:"setting",value:r.value}));
  for(const [kind,rows,rpc] of [["ai",ai.data??[],"get_app_ai_secret"],["integration",integrations.data??[],"get_app_integration_secret"]] as const){
    for(const r of rows){
      if(!(kind==="ai"?(aiSecretKeys as readonly string[]).includes(r.key):(integrationKeys as readonly string[]).includes(r.key)))throw Error("Unsupported registry entry");
      const {data,error}=await db.rpc(rpc,{p_key:r.key});
      if(error||typeof data!=="string")throw Error("Managed entry unavailable");
      entries.push({kind,key:r.key,value:data});
    }
  }
  return validateBackupEntries(entries);
}
/** Build a migration plan without ever returning secret values to the browser.
 * Existing records (including disabled records) are protected by the atomic
 * restore RPC. Only the current server's allowlisted values are considered.
 */
export function deploymentAdoptionPlan(env:NodeJS.ProcessEnv,existing:ReadonlySet<string>){
 const entries:Entry[]=[];
 const rows:{key:string;kind:Entry["kind"];status:"existing"|"available"|"invalid"|"absent";activation:string}[]=[];
 const definitions:[string,Entry["kind"]][]=[
  ...aiSecretKeys.map(key=>[key,"ai"] as [string,Entry["kind"]]),
  ...integrationKeys.map(key=>[key,"integration"] as [string,Entry["kind"]]),
  ["SALES_REPLY_TO","setting"],["RESEND_FROM_EMAIL","setting"],
 ];
 for(const [key,kind] of definitions){
  const value=env[key]?.trim()||"";
  let status:typeof rows[number]["status"]="absent";
  if(existing.has(key))status="existing";
  else if(value){
   const valid=kind==="ai"?validAiSecret(value):kind==="integration"?validIntegrationSecret(key as IntegrationKey,value):validEmailConfig(value);
   if(valid){status="available";entries.push({key,kind,value});}else status="invalid";
  }
  rows.push({key,kind,status,activation:kind==="setting"?"Same value, immediate runtime override":"Stored disabled; verify and activate before removing fallback"});
 }
 return {rows,entries};
}
export function registerPortableConfigRoutes(app:Application,{authenticate,superAdminOnly,supabaseAdmin,rateLimit}:{authenticate:any;superAdminOnly:any;supabaseAdmin:Store;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>any}){
  const prefix="/api/admin/environment-manager/portable";
  const limit=rateLimit({windowMs:60000,max:4,keyPrefix:"portable-config-transfer"});
  function guard(req:any,res:any,next:any){res.set("Cache-Control","private, no-store");if(!isProductionConfigProfile()||!hasMfa(req))return res.status(403).json({error:"Production super-admin MFA (AAL2) required."});next();}
  app.post(prefix+"/adopt-deployment",authenticate,superAdminOnly,limit,guard,async(req:any,res:any)=>{
    const body=z.object({mode:z.enum(["preview","stage"]),confirm:z.string().max(64).optional()}).strict().safeParse(req.body);
    if(!body.success||(body.data.mode==="stage"&&body.data.confirm!=="ADOPT DEPLOYMENT CONFIG"))return res.status(400).json({error:"Choose preview or explicitly confirm adoption."});
    try{
      const existing=await existingKeys(supabaseAdmin);
      const {rows,entries}=deploymentAdoptionPlan(process.env,existing);
      if(body.data.mode==="preview")return res.json({rows,available:entries.length});
      if(!entries.length)return res.json({rows,staged:[],count:0});
      // Reuse the existing transaction: conflicting rows cause a rollback;
      // credentials are created disabled, runtime email settings keep the same value.
      const {error}=await supabaseAdmin.rpc("restore_portable_app_config",{p_entries:validateBackupEntries(entries),p_actor:req.user.id});
      if(error)throw Error("Adoption transaction rejected");
      return res.json({rows,staged:entries.map(({key,kind})=>({key,kind})),count:entries.length});
    }catch{return res.status(503).json({error:"Adoption unavailable. Rescan; no existing managed values were overwritten. Keep host fallbacks."});}
  });
  // Resend uses the purpose-specific provider vault, not the generic
  // integration registry. Stage the current environment pair as an unassigned
  // account so neither transactional nor sales routing changes unexpectedly.
  app.post(prefix+"/adopt-resend",authenticate,superAdminOnly,limit,guard,async(req:any,res:any)=>{
    if(!z.object({confirm:z.literal("STAGE RESEND FALLBACK")}).strict().safeParse(req.body).success)return res.status(400).json({error:"Confirm the Resend account staging action."});
    const key=process.env.RESEND_API_KEY?.trim()||"";
    const from=process.env.RESEND_FROM_EMAIL?.trim()||"";
    const mailbox=/^[^<>]+<([^<>]+)>$/.exec(from)?.[1]?.trim()||from;
    if(!/^re_[A-Za-z0-9_-]{12,256}$/.test(key)||from.length>320||/[\r\n]/.test(from)||!validEmailConfig(mailbox))return res.status(400).json({error:"The deployment does not contain a valid Resend key and sender pair. Use the existing Email Provider Settings."});
    const name="Migrated deployment fallback";
    try{
      const {data:existing,error:lookupError}=await supabaseAdmin.from("resend_provider_accounts").select("id").eq("name",name).maybeSingle();
      if(lookupError)throw Error("Provider inventory unavailable");
      if(existing)return res.json({status:"already_staged",accountId:existing.id});
      const {data,error}=await supabaseAdmin.rpc("save_resend_provider_account",{p_account_id:null,p_name:name,p_from_address:from,p_api_key:key});
      if(error||!data?.id)throw Error("Provider staging unavailable");
      return res.json({status:"staged",accountId:data.id,assigned:false});
    }catch{return res.status(503).json({error:"Resend fallback staging failed. Check existing accounts before retrying. No email was sent."});}
  });
  app.post(prefix+"/export",authenticate,superAdminOnly,limit,guard,async(req:any,res:any)=>{
    const body=z.object({passphrase:passSchema,confirm:z.literal("EXPORT MANAGED CONFIG")}).safeParse(req.body);
    if(!body.success)return res.status(400).json({error:"A passphrase of at least 20 characters and explicit confirmation are required."});
    try{
      const entries=await loadManagedEntries(supabaseAdmin);
      const envelope=await sealConfig(entries,body.data.passphrase);
      const {error}=await supabaseAdmin.from("app_config_transfer_audit").insert({actor:req.user.id,action:"encrypted_export",entry_count:entries.length});
      if(error)throw Error("Audit unavailable");
      return res.json({envelope,count:entries.length});
    }catch{return res.status(503).json({error:"Encrypted backup could not be created. Adopt at least one managed value and check configuration availability."});}
  });
  app.post(prefix+"/restore",authenticate,superAdminOnly,limit,guard,async(req:any,res:any)=>{
    const body=z.object({passphrase:passSchema,envelope:envelopeSchema,mode:z.enum(["preview","stage"]),confirm:z.string().max(64).optional()}).safeParse(req.body);
    if(!body.success||(body.data.mode==="stage"&&body.data.confirm!=="RESTORE MISSING CONFIG"))return res.status(400).json({error:"Invalid backup request or missing confirmation."});
    try{
      const entries=await openConfig(body.data.envelope,body.data.passphrase);
      const existing=await existingKeys(supabaseAdmin);
      const plan=entries.map(e=>({key:e.key,kind:e.kind,conflict:existing.has(e.key),activation:e.kind==="setting"?"immediate":"staged-disabled"}));
      if(body.data.mode==="preview")return res.json({plan,canRestore:!plan.some(x=>x.conflict)});
      if(plan.some(x=>x.conflict))return res.status(409).json({error:"Destination already contains one or more entries. Nothing was restored."});
      const {error}=await supabaseAdmin.rpc("restore_portable_app_config",{p_entries:entries,p_actor:req.user.id});
      if(error)throw Error("Atomic restore rejected");
      return res.json({restored:plan});
    }catch{return res.status(400).json({error:"Backup could not be opened or restored. Check the passphrase, format and destination conflicts."});}
  });
}
