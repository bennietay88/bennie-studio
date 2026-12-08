import type { Application } from "express";
import { z } from "zod";
import { parse } from "dotenv";
import { structuredLog } from "./observability.js";

const targetSchema=z.enum(["production","preview","development"]);
const identifier=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const connectionSchema=z.object({
  projectId:identifier,
  teamId:identifier.optional(),
  token:z.string().min(8).max(4096).regex(/^[^\s]+$/),
});
type Connection=z.infer<typeof connectionSchema>;
type Target=z.infer<typeof targetSchema>;
export type EnvRow={key:string;type:string;targets:Target[];branchSpecific:boolean;customEnvironment:boolean};
const validKey=/^[A-Za-z_][A-Za-z0-9_]{0,255}$/;
const secretTypes=new Set(["sensitive","secret"]);
const platformKey=/^VERCEL_(?:PROJECT_ID|TEAM_ID|ORG_ID|TOKEN|ENV|URL|GIT_)/;

export function safeManifest(input:unknown):{rows:EnvRow[];hiddenProductionEnvCount:number} {
  const payload=input as any;
  if(!Array.isArray(payload?.envs)) throw new Error("Invalid Vercel inventory response");
  const rows:EnvRow[]=payload.envs.filter((row:any)=>typeof row?.key==="string"&&validKey.test(row.key)).map((row:any)=>({
    key:row.key,
    type:["encrypted","plain","sensitive","secret","config","system"].includes(row.type)?row.type:"unknown",
    targets:(Array.isArray(row.target)?row.target:[row.target]).filter((v:unknown)=>targetSchema.safeParse(v).success),
    branchSpecific:Boolean(row.gitBranch),
    customEnvironment:Array.isArray(row.customEnvironmentIds)&&row.customEnvironmentIds.length>0,
  }));
  return {rows,hiddenProductionEnvCount:Math.max(0,Number(payload.hiddenProductionEnvCount)||0)};
}
export function compareManifests(source:EnvRow[],destination:EnvRow[]) {
  return source.flatMap(row=>(row.targets.length?row.targets:[null]).map(target=>{
    const needsReview=row.branchSpecific||row.customEnvironment||!target||row.type==="system"||row.type==="unknown"||platformKey.test(row.key);
    const present=destination.some(d=>d.key===row.key&&d.targets.includes(target as Target));
    const status=needsReview?"manual-review":present?"already-present":secretTypes.has(row.type)?"replacement-required":"missing";
    return {key:row.key,target,type:row.type,status};
  }));
}
export function prepareImport(text:string, target:Target, existing:EnvRow[], protect:boolean) {
  const parsed=parse(text);
  const keys=Object.keys(parsed);
  if(!keys.length||keys.length>100)throw new Error("Provide between 1 and 100 variables.");
  if(target==="development"&&protect)throw new Error("Vercel protected secrets are supported in production and preview only.");
  return keys.map(key=>{
    if(!validKey.test(key)||platformKey.test(key))throw new Error("Invalid or reserved variable name.");
    if(parsed[key].length===0)throw new Error("Blank values are not imported.");
    if(Buffer.byteLength(parsed[key],"utf8")>24000)throw new Error("A value exceeds the import size limit.");
    if(existing.some(row=>row.key===key&&(row.targets.includes(target)||row.customEnvironment||row.branchSpecific)))throw new Error("At least one variable already exists or has a special scope. Nothing was submitted.");
    return {key,value:parsed[key],type:protect?"sensitive":"encrypted",target:[target]};
  });
}
export function selectReplaceableVariable(payload:unknown,key:string,targets:Target[]) {
  if(!validKey.test(key)||platformKey.test(key)||!targets.length)throw new Error("Invalid or reserved variable name.");
  const raw=(payload as any)?.envs;
  if(!Array.isArray(raw))throw new Error("Invalid Vercel inventory response.");
  const manifest=safeManifest(payload);
  if(manifest.hiddenProductionEnvCount>0)throw new Error("Incomplete inventory.");
  const exact=(a:string[],b:string[])=>[...new Set(a)].sort().join(",")===[...new Set(b)].sort().join(",");
  const matching=raw.filter((row:any)=>row?.key===key&&exact(Array.isArray(row.target)?row.target:[row.target],targets));
  if(matching.length!==1)throw new Error("Variable is missing or ambiguous. Rescan.");
  const row=matching[0];
  if(row.gitBranch||row.customEnvironmentIds?.length||row.type==="system"||!["encrypted","plain","sensitive","secret","config"].includes(row.type)||!identifier.safeParse(row.id).success)throw new Error("Variable has a protected or special scope. Use Vercel directly.");
  return row.id as string;
}
function connectionUrl(connection:Connection, version:string, suffix:string, query:Record<string,string>={}) {
  const url=new URL("https://api.vercel.com/"+version+"/projects/"+encodeURIComponent(connection.projectId)+"/env"+suffix);
  if(connection.teamId)url.searchParams.set("teamId",connection.teamId);
  for(const [key,value] of Object.entries(query))url.searchParams.set(key,value);
  return url;
}
async function callVercel(connection:Connection,version:string, suffix:string,query:Record<string,string>,init:RequestInit={}) {
  const response=await fetch(connectionUrl(connection,version,suffix,query),{
    ...init,redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{Authorization:"Bearer "+connection.token,"Content-Type":"application/json"},
  });
  if(!response.ok)throw new Error("Vercel request rejected ("+response.status+"). Check account, project, scope and permissions.");
  return response;
}
async function loadManifest(connection:Connection) {
  const response=await callVercel(connection,"v9","",{decrypt:"false"});
  return safeManifest(await response.json());
}
function hasMfa(req:any) {
  // authenticate has already verified this exact bearer token with Supabase.
  try {
    const token=String(req.headers.authorization).split(" ")[1];
    const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));
    return claims.aal==="aal2"&&claims.sub===req.user.id;
  } catch {return false;}
}
type Dependencies={authenticate:any;superAdminOnly:any;rateLimit:(options:{windowMs:number;max:number;keyPrefix:string})=>any};
export function registerVercelEnvironmentRoutes(app:Application,{authenticate,superAdminOnly,rateLimit}:Dependencies) {
  const prefix="/api/admin/environment-manager/vercel";
  const guard=rateLimit({windowMs:60_000,max:12,keyPrefix:"vercel-env-admin"});
  app.post(prefix+"/scan",authenticate,superAdminOnly,guard,async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    const body=connectionSchema.safeParse(req.body);
    if(!body.success)return res.status(400).json({error:"Enter a valid project ID, team ID (if required) and scoped Vercel token."});
    try {return res.json(await loadManifest(body.data));}
    catch{return res.status(502).json({error:"Unable to scan this Vercel project. Check project access and token scope."});}
  });
  app.post(prefix+"/import",authenticate,superAdminOnly,guard,async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(process.env.VERCEL_ENV!=="production"||!hasMfa(req))return res.status(403).json({error:"A production super-admin session with MFA (AAL2) is required to write Vercel variables."});
    const schema=z.object({connection:connectionSchema,target:targetSchema,secretText:z.string().min(1).max(60000),protect:z.boolean(),confirmProject:identifier});
    const body=schema.safeParse(req.body);
    if(!body.success||body.data.confirmProject!==body.data.connection.projectId)return res.status(400).json({error:"Check the import and explicitly confirm the destination project ID."});
    const {connection,target,secretText,protect}=body.data;
    let entries:ReturnType<typeof prepareImport>;
    try {
      const existing=await loadManifest(connection);
      if(existing.hiddenProductionEnvCount>0)return res.status(409).json({error:"Some variables are hidden by Vercel. Use a credential that can list all variable names."});
      entries=prepareImport(secretText,target,existing.rows,protect);
    } catch(e) {
      const allowed=["Provide between 1 and 100 variables.","Vercel protected secrets are supported in production and preview only.","Invalid or reserved variable name.","Blank values are not imported.","A value exceeds the import size limit.","At least one variable already exists or has a special scope. Nothing was submitted."];
      const message=e instanceof Error&&allowed.includes(e.message)?e.message:"Unable to prepare import. No changes were submitted.";
      return res.status(400).json({error:message});
    }
    try {
      await callVercel(connection,"v10","",{upsert:"false"},{method:"POST",body:JSON.stringify(entries)});
      const after=await loadManifest(connection);
      const verified=entries.filter(e=>after.rows.some(row=>row.key===e.key&&row.targets.includes(target))).map(e=>e.key);
      structuredLog("info","vercel_env_import",{actor:req.user.id,projectId:connection.projectId,target,requested:entries.length,verified:verified.length});
      return res.json({requested:entries.map(e=>e.key),verified,redeployRequired:true});
    } catch {
      // A network failure after submission is ambiguous. Never retry automatically.
      return res.status(502).json({error:"Vercel import result could not be verified. Rescan the destination before retrying; some entries may have been created."});
    }
  });
  app.post(prefix+"/replace",authenticate,superAdminOnly,guard,async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(process.env.VERCEL_ENV!=="production"||!hasMfa(req))return res.status(403).json({error:"A production super-admin session with MFA (AAL2) is required to replace Vercel variables."});
    const schema=z.object({connection:connectionSchema,key:z.string().regex(validKey),targets:z.array(targetSchema).min(1).max(3),secretValue:z.string().min(1).max(24000),confirmProject:identifier,confirmKey:z.string().regex(validKey)});
    const body=schema.safeParse(req.body);
    if(!body.success||body.data.confirmProject!==body.data.connection.projectId||body.data.confirmKey!==body.data.key)return res.status(400).json({error:"Explicitly confirm both the project ID and variable name."});
    const {connection,key,targets,secretValue}=body.data;
    if(Buffer.byteLength(secretValue,"utf8")>24000)return res.status(400).json({error:"Value exceeds the size limit."});
    let id:string;
    try {
      const response=await callVercel(connection,"v9","",{decrypt:"false"});
      id=selectReplaceableVariable(await response.json(),key,targets);
    } catch {return res.status(409).json({error:"Unable to match the exact variable and scope. Rescan the destination or use Vercel directly. No replacement was submitted."});}
    try {
      await callVercel(connection,"v9","/"+encodeURIComponent(id),{}, {method:"PATCH",body:JSON.stringify({value:secretValue})});
      const after=await loadManifest(connection);
      const present=after.rows.some(row=>row.key===key&&targets.every(t=>row.targets.includes(t)));
      structuredLog("info","vercel_env_replace",{actor:req.user.id,projectId:connection.projectId,key,targets,metadataVerified:present});
      return res.json({accepted:true,metadataVerified:present,redeployRequired:true});
    } catch {
      return res.status(502).json({error:"The replacement result could not be verified. Check the Vercel project before retrying."});
    }
  });
}
