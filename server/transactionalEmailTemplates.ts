
import { randomUUID } from "node:crypto";
import { transactionalKeys, transactionalDefinitions, isTransactionalKey, validateTransactionalTemplate, renderTransactionalTemplate, demoTransactionalContext } from "../src/lib/transactionalEmailTemplates.js";
import type { TransactionalKey, TransactionalTemplate } from "../src/lib/transactionalEmailTemplates.js";

type Version = { id: string; template: TransactionalTemplate; at: string; by: string };
type RecordState = { draft: TransactionalTemplate | null; published: TransactionalTemplate | null; history: Version[]; revision: string; updatedBy: string | null; updatedAt: string | null };
const idFor = (key: TransactionalKey) => "transactional_email_template_"+key;
const empty = (): RecordState => ({draft:null,published:null,history:[],revision:"default",updatedBy:null,updatedAt:null});
function stateFor(key:TransactionalKey, value:any):RecordState {
  if (!value || typeof value.revision !== "string") return empty();
  return {
    draft: validateTransactionalTemplate(key,value.draft)?value.draft:null,
    published: validateTransactionalTemplate(key,value.published)?value.published:null,
    history: Array.isArray(value.history)?value.history.filter((v:any)=>v && typeof v.id==="string" && validateTransactionalTemplate(key,v.template)).slice(0,20):[],
    revision:value.revision, updatedBy:value.updatedBy||null, updatedAt:value.updatedAt||null,
  };
}
async function read(db:any,key:TransactionalKey) {
  const {data,error}=await db.from("settings").select("content,updated_at").eq("id",idFor(key)).maybeSingle();
  if(error) throw error;
  return {row:data,state:stateFor(key,data?.content)};
}
/** A fresh read for every dispatch: no deployment or stale process-local cache required. */
export async function loadTransactionalTemplate(db:any,key:TransactionalKey) {
  try { return (await read(db,key)).state.published || transactionalDefinitions[key].defaults; }
  catch { return transactionalDefinitions[key].defaults; }
}
export function registerTransactionalTemplateRoutes({app,authenticate,supabaseAdmin,getProfileForUser,rateLimit,sendConfiguredEmail,EMAIL_SCHEMA}:any) {
  const authorized=async(req:any,res:any)=>{
    try {
      const profile=await getProfileForUser(req.user.id);
      if(profile?.role==="super_admin" && profile?.status==="active") return true;
    } catch {}
    res.status(403).json({error:"Super admin required"}); return false;
  };
  const base="/api/admin/transactional-email-templates";
  app.get(base,authenticate,async(req:any,res:any)=>{
    if(!await authorized(req,res))return;
    try{
      const records=await Promise.all(transactionalKeys.map(async key=>[key,(await read(supabaseAdmin,key)).state]));
      res.set("Cache-Control","no-store");
      return res.json({templates:Object.fromEntries(records)});
    }catch{return res.status(503).json({error:"Unable to load email templates"});}
  });
  app.patch(base+"/:key",authenticate,async(req:any,res:any)=>{
    if(!await authorized(req,res))return;
    const key=req.params.key;
    if(!isTransactionalKey(key))return res.status(404).json({error:"Unknown template"});
    const {action,template,revision,versionId}=req.body||{};
    if(typeof revision!=="string" || revision.length>100 || !["draft","publish","reset","rollback"].includes(action))return res.status(422).json({error:"Invalid template operation"});
    if(["draft","publish"].includes(action)&&!validateTransactionalTemplate(key,template))return res.status(422).json({error:"Invalid fields or unsupported variables"});
    try{
      const {row,state}=await read(supabaseAdmin,key);
      if(state.revision!==revision)return res.status(409).json({error:"Template changed. Reload before saving."});
      const at=new Date().toISOString();
      const next={...state,revision:randomUUID(),updatedAt:at,updatedBy:req.user.id};
      if(action==="draft")next.draft=template;
      else{
        const rollback=state.history.find(v=>v.id===versionId);
        if(action==="rollback"&&!rollback)return res.status(404).json({error:"Version not found"});
        const prior=state.published||transactionalDefinitions[key].defaults;
        next.history=[{id:randomUUID(),template:prior,at,by:req.user.id},...state.history].slice(0,20);
        next.published=action==="reset"?null:action==="rollback"?rollback!.template:template;
        next.draft=null;
      }
      const payload={content:next,updated_at:at};
      const result=row
        ? await supabaseAdmin.from("settings").update(payload).eq("id",idFor(key)).filter("content->>revision","eq",revision).select("id").maybeSingle()
        : await supabaseAdmin.from("settings").insert({id:idFor(key),...payload}).select("id").maybeSingle();
      if(result.error?.code==="23505"||(!result.error&&!result.data))return res.status(409).json({error:"Template changed. Reload before saving."});
      if(result.error)throw result.error;
      return res.json({state:next});
    }catch{return res.status(503).json({error:"Unable to save email template"});}
  });
  app.post(base+"/:key/test",authenticate,rateLimit({windowMs:600000,max:3,keyPrefix:"transactional-template-test",key:(req:any)=>req.user?.id||"anonymous"}),async(req:any,res:any)=>{
    if(!await authorized(req,res))return;
    const key=req.params.key, candidate=req.body?.template;
    if(!isTransactionalKey(key)||!validateTransactionalTemplate(key,candidate))return res.status(422).json({error:"Invalid template"});
    if(!EMAIL_SCHEMA.safeParse(req.user.email).success)return res.status(403).json({error:"Admin email unavailable"});
    try{
      const rendered=renderTransactionalTemplate(key,candidate,demoTransactionalContext,"https://app.bennietay.com/");
      const result=await sendConfiguredEmail("transactional",{...rendered,subject:"[TEST] "+rendered.subject,to:req.user.email});
      if(result.error||!result.data?.id)throw new Error("TEST_NOT_ACCEPTED");
      return res.json({success:true});
    }catch{return res.status(502).json({error:"Test email could not be accepted by the provider"});}
  });
}
