import {isProductionConfigProfile} from "./appConfigProfile.js";
import type { Application } from "express";
export const aiSecretKeys=["OPENAI_API_KEY","DEEPSEEK_API_KEY"] as const;
export type AiSecretKey=typeof aiSecretKeys[number];
type Store={from:(table:string)=>any;rpc:(name:string,args:any)=>any};
export function validAiSecret(value:unknown):value is string {
  return typeof value==="string"&&value.length>=10&&value.length<=4096&&!/\s|TODO|PLACEHOLDER|YOUR_|^MY_|^GEMINI_/i.test(value);
}
export async function resolveAiSecret(db:Store,key:AiSecretKey,env:NodeJS.ProcessEnv=process.env):Promise<string> {
  const fallback=validAiSecret(env[key]?.trim())?env[key]!.trim():"";
  if(!isProductionConfigProfile(env))return fallback;
  try {
    const {data,error}=await db.rpc("get_app_ai_secret",{p_key:key});
    if(!error&&validAiSecret(data))return data;
  }catch{/* Preserve deployment fallback. Never log secret material. */}
  return fallback;
}
function hasMfa(req:any){
  // The authenticate middleware verifies the exact bearer token with Supabase.
  try{const token=String(req.headers.authorization).split(" ")[1];const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));return claims.aal==="aal2"&&claims.sub===req.user.id;}catch{return false;}
}
export function registerRuntimeAiSecretRoutes(app:Application,deps:{authenticate:any;superAdminOnly:any;supabaseAdmin:Store;rateLimit:(options:{windowMs:number;max:number;keyPrefix:string})=>any}){
  const {authenticate,superAdminOnly,supabaseAdmin,rateLimit}=deps;
  const prefix="/api/admin/environment-manager/ai-secrets";
  app.get(prefix,authenticate,superAdminOnly,async(_req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(!isProductionConfigProfile())return res.json({storeReady:false,rows:[],production:false});
    try {
      const {data,error}=await supabaseAdmin.from("app_ai_secret_registry").select("key,enabled,updated_at");
      if(error)throw Error("Registry unavailable");
      return res.json({storeReady:true,production:true,rows:aiSecretKeys.map(key=>{
        const row=(data??[]).find((r:any)=>r.key===key);
        return {key,enabled:row?.enabled===true,stored:Boolean(row),updatedAt:row?.updated_at??null,fallbackConfigured:validAiSecret(process.env[key]?.trim())};
      })});
    }catch{return res.status(503).json({error:"AI credential registry is unavailable."});}
  });
  app.put(prefix+"/:key",authenticate,superAdminOnly,rateLimit({windowMs:60_000,max:8,keyPrefix:"runtime-ai-secret-write"}),async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(!isProductionConfigProfile()||!hasMfa(req))return res.status(403).json({error:"Production super-admin MFA (AAL2) is required."});
    const key=String(req.params.key) as AiSecretKey;
    if(!aiSecretKeys.includes(key)||req.body?.confirmKey!==key)return res.status(400).json({error:"Confirm an approved provider credential name."});
    const action=req.body?.action;
    if(!["save","adopt","reset","activate","verify"].includes(action))return res.status(400).json({error:"Invalid action."});
    let value:unknown=action==="adopt"?process.env[key]?.trim():action==="save"?req.body?.secret:null;
    if(action==="activate"){try{const {data,error}=await supabaseAdmin.rpc("get_stored_app_ai_secret",{p_key:key});if(error)throw Error("Stored credential unavailable");value=data;}catch{return res.status(503).json({error:"Stored credential is unavailable."});}}
    if(action==="verify"){value=await resolveAiSecret(supabaseAdmin,key);}
    if(action==="activate"||action==="verify"){
      if(!validAiSecret(value))return res.status(400).json({error:"No usable provider credential."});
      try{const url=key==="OPENAI_API_KEY"?"https://api.openai.com/v1/models":"https://api.deepseek.com/v1/models";const probe=await fetch(url,{headers:{Authorization:"Bearer "+value},redirect:"error",signal:AbortSignal.timeout(8000)});if(!probe.ok)return res.status(422).json({error:"Provider did not accept the model-list request."});if(action==="verify")return res.json({ok:true,verified:true});}catch{return res.status(503).json({error:"Provider connectivity could not be verified."});}
    }
    if(action!=="reset"&&!validAiSecret(value))return res.status(400).json({error:"No usable credential supplied or available in the deployment."});
    if(action==="reset"&&!validAiSecret(process.env[key]?.trim()))return res.status(409).json({error:"No deployment fallback is configured. Supply a replacement credential instead."});
    try{
      const {error}=await supabaseAdmin.rpc("set_app_ai_secret",{p_key:key,p_secret:value,p_actor:req.user.id,p_enabled:action!=="reset"});
      if(error)throw Error("Credential write failed");
      return res.json({ok:true});
    }catch{return res.status(503).json({error:"Credential could not be saved. Existing configuration was not deliberately removed."});}
  });
}
