import type {SupabaseClient} from "@supabase/supabase-js";
import {createWebsiteAuditService} from "./websiteAuditService.js";
import {randomUUID} from "node:crypto";
import {freemem,totalmem} from "node:os";
import {z} from "zod";

export const LocalResearchInput=z.object({url:z.string().url().max(2048),businessName:z.string().max(160).optional(),industry:z.string().max(160).optional()}).strict();
export const LocalDiscoveryInput=z.object({url:z.string().url().max(2048)}).strict();
export function extractResearchCandidates(html:string,source:string){
 const origin=new URL(source);const candidates=new Map<string,{url:string;source:string;label:string}>();
 for(const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  if(candidates.size>=50)break;
  try{
   const target=new URL(match[1].replace(/&amp;/g,"&"),origin);
   if(!["http:","https:"].includes(target.protocol)||target.username||target.password||target.hostname===origin.hostname||target.port||/\.(pdf|zip|png|jpg|jpeg|gif|webp)$/i.test(target.pathname))continue;
   const host=target.hostname.toLowerCase().replace(/^www\./,"");
   if(!host.includes(".")||/^(?:\d+\.){3}\d+$/.test(host)||["facebook.com","instagram.com","linkedin.com","youtube.com","twitter.com","x.com","tiktok.com","google.com"].some(x=>host===x||host.endsWith("."+x)))continue;
   if(!candidates.has(host))candidates.set(host,{url:target.origin,source:origin.href,label:match[2].replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim().slice(0,160)||host});
  }catch{/* Ignore malformed links. */}
 }
 return [...candidates.values()];
}
export const LocalDraftInput=z.object({model:z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/),kind:z.enum(["website","seo","social","proposal"]),brief:z.string().min(10).max(6000)}).strict();
export const FinanceExportInput=z.object({from:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),to:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).strict();

export function createLocalAdvancedTools(db:SupabaseClient){
 const audits=createWebsiteAuditService(db);
 let researchBusy=false,draftBusy=false;
 function requireLocal(){if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("LOCAL_RUNTIME_REQUIRED");}
 async function research(input:z.infer<typeof LocalResearchInput>){
  requireLocal();if(researchBusy)throw Error("RESEARCH_BUSY");if(freemem()/totalmem()<0.12)throw Error("LOW_MEMORY");
  researchBusy=true;
  try{await audits.assertPublicAuditUrl(input.url);return await audits.runWebsiteAudit({...input,leadId:null,leadEmail:null,requestId:randomUUID()});}
  finally{researchBusy=false;}
 }
 async function discover(input:z.infer<typeof LocalDiscoveryInput>){
  requireLocal();if(researchBusy)throw Error("RESEARCH_BUSY");researchBusy=true;
  try{
   await audits.assertPublicAuditUrl(input.url);
   const fetched=await audits.fetchAuditResource(input.url,"GET");
   if(!fetched.response.ok||!/text\/html|application\/xhtml\+xml/i.test(fetched.response.headers.get("content-type")||""))throw Error("DIRECTORY_UNAVAILABLE");
   const html=await fetched.response.text();
   if(html.length>1500000)throw Error("DIRECTORY_TOO_LARGE");
   return {candidates:extractResearchCandidates(html,fetched.finalUrl),source:fetched.finalUrl};
  }finally{researchBusy=false;}
 }
 async function models(){
  requireLocal();
  const response=await fetch("http://127.0.0.1:11434/api/tags",{signal:AbortSignal.timeout(3000),redirect:"error"});
  if(!response.ok)throw Error("LOCAL_MODEL_UNAVAILABLE");
  const data=await response.json();
  if(!Array.isArray(data.models))throw Error("LOCAL_MODEL_UNAVAILABLE");
  return data.models.filter((m:any)=>Number(m.size)>0&&!m.remote_host&&!m.remote_model&&!/(?:^|[-:])cloud(?:$|[-:])/i.test(String(m.name||""))).map((m:any)=>String(m.name||"")).filter((m:string)=>/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(m)).slice(0,50);
 }
 async function draft(input:z.infer<typeof LocalDraftInput>){
  requireLocal();if(draftBusy)throw Error("LOCAL_DRAFT_BUSY");if(freemem()/totalmem()<0.12)throw Error("LOW_MEMORY");
  draftBusy=true;
  try{
   if(!(await models()).includes(input.model))throw Error("MODEL_NOT_INSTALLED");
   const response=await fetch("http://127.0.0.1:11434/api/generate",{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",signal:AbortSignal.timeout(120000),body:JSON.stringify({model:input.model,stream:false,options:{num_predict:1200,temperature:0.3},prompt:"Prepare an editable "+input.kind+" draft for Bennie Studio. Use only verified facts in the brief; mark unknowns for review. Do not invent testimonials, results, rankings, guarantees or prices. Output plain text only. Do not publish or send. Brief: "+input.brief})});
   if(!response.ok)throw Error("LOCAL_DRAFT_FAILED");
   const data=await response.json();
   if(typeof data.response!=="string")throw Error("LOCAL_DRAFT_FAILED");
   return {draft:data.response.slice(0,24000),model:input.model};
  }finally{draftBusy=false;}
 }
 async function finance(input:z.infer<typeof FinanceExportInput>){
  requireLocal();
  const from=Date.parse(input.from+"T00:00:00.000Z"),to=Date.parse(input.to+"T00:00:00.000Z");
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<from||to-from>366*86400000||new Date(from).toISOString().slice(0,10)!==input.from||new Date(to).toISOString().slice(0,10)!==input.to)throw Error("INVALID_DATE_RANGE");
  const end=new Date(to+86400000).toISOString();
  const rows:any[]=[];
  const fields="id,transaction_date,transaction_type,status,currency,amount,net_amount,base_currency,base_currency_amount,category,reconciliation_status";
  // No names, payment identifiers, notes or account credentials are exported.
  for(let offset=0;offset<10000;offset+=500){
   const {data,error}=await db.from("finance_transactions").select(fields).gte("transaction_date",new Date(from).toISOString()).lt("transaction_date",end).order("transaction_date",{ascending:true}).order("id",{ascending:true}).range(offset,offset+499);
   if(error)throw Error("FINANCE_EXPORT_UNAVAILABLE");
   rows.push(...(data||[]));if(!data||data.length<500)return {rows,truncated:false,timezone:"UTC"};
  }
  return {rows,truncated:true,timezone:"UTC"};
 }
 return {research,discover,models,draft,finance};
}
