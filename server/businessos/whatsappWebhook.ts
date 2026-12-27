import {createHmac,timingSafeEqual} from "node:crypto";
import type {Express,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";

type RawRequest={rawBody?:Buffer;headers:Record<string,string|string[]|undefined>;query:Record<string,unknown>};
const safeEqual=(left:string,right:string)=>{const a=Buffer.from(left),b=Buffer.from(right);return a.length===b.length&&timingSafeEqual(a,b);};
function phoneIds(payload:any):string[]{
 const found=new Set<string>();
 for(const entry of Array.isArray(payload?.entry)?payload.entry:[])
  for(const change of Array.isArray(entry?.changes)?entry.changes:[]){
   const id=String(change?.value?.metadata?.phone_number_id||"");
   if(/^[0-9]{5,40}$/.test(id))found.add(id);
  }
 return [...found];
}
export function registerWhatsAppWebhookRoutes(app:Express,supabaseAdmin:SupabaseClient){
 const verify:RequestHandler=(req:any,res)=>{
  const expected=process.env.WHATSAPP_META_VERIFY_TOKEN||"";
  const mode=String(req.query["hub.mode"]||"");
  const token=String(req.query["hub.verify_token"]||"");
  const challenge=String(req.query["hub.challenge"]||"");
  if(!expected||mode!=="subscribe"||!safeEqual(token,expected)||!/^\d{1,200}$/.test(challenge))
   return res.status(403).send("Webhook verification failed.");
  res.setHeader("Cache-Control","no-store");
  return res.status(200).type("text/plain").send(challenge);
 };
 const receive:RequestHandler=async(req:RawRequest,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  const secret=process.env.META_APP_SECRET||"";
  const raw=req.rawBody;
  const signature=String(req.headers["x-hub-signature-256"]||"");
  if(!secret||!Buffer.isBuffer(raw)||raw.length===0||raw.length>1024*1024||!/^sha256=[a-f0-9]{64}$/i.test(signature))
   return res.status(401).json({error:"Webhook authentication failed."});
  const expected="sha256="+createHmac("sha256",secret).update(raw).digest("hex");
  if(!safeEqual(signature.toLowerCase(),expected.toLowerCase()))
   return res.status(401).json({error:"Webhook authentication failed."});
  let payload:any;
  try{payload=JSON.parse(raw.toString("utf8"));}catch{return res.status(400).json({error:"Invalid webhook payload."});}
  if(payload?.object!=="whatsapp_business_account")return res.status(200).json({received:true});
  const ids=phoneIds(payload);
  if(!ids.length)return res.status(200).json({received:true,processed:0});
  let receivedMessages=0,updatedStatuses=0;
  try{
   for(const id of ids){
    const result=await supabaseAdmin.rpc("studio_businessos_ingest_whatsapp",{p_phone_number_id:id,p_payload:payload});
    if(result.error)throw result.error;
    receivedMessages+=Number(result.data?.receivedMessages||0);
    updatedStatuses+=Number(result.data?.updatedStatuses||0);
   }
   return res.status(200).json({received:true,receivedMessages,updatedStatuses});
  }catch{
   // A non-2xx response asks Meta to retry. Idempotency keys prevent duplicates.
   return res.status(503).json({error:"Webhook could not be processed."});
  }
 };
 app.get("/api/businessos/webhooks/whatsapp",verify);
 app.post("/api/businessos/webhooks/whatsapp",receive);
}
