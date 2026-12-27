import {createHash} from "node:crypto";
import {lookup} from "node:dns/promises";
import {isIP} from "node:net";
import https from "node:https";
import type {SupabaseClient} from "@supabase/supabase-js";

type Watch={id:string;business_id:string;competitor_name:string;website_url:string;market_code:string;last_content_hash:string|null};
function publicIp(address:string){
 const family=isIP(address);
 if(family===4){
  const p=address.split(".").map(Number);if(p.length!==4||p.some(n=>n<0||n>255))return false;
  const [a,b]=p;
  return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===0)||(a===192&&b===168)||(a===198&&(b===18||b===19||b===51))||(a===203&&b===0));
 }
 if(family===6){
  const v=address.toLowerCase().split("%")[0];
  if(v==="::"||v==="::1"||v.startsWith("fc")||v.startsWith("fd")||v.startsWith("fe8")||v.startsWith("fe9")||v.startsWith("fea")||v.startsWith("feb")||v.startsWith("ff")||v.startsWith("2001:db8"))return false;
  const first=parseInt(v.split(":")[0]||"0",16);return first>=0x2000&&first<=0x3fff;
 }
 return false;
}
async function pinnedAddress(host:string){
 if(isIP(host))throw Error("PUBLIC_HOSTNAME_REQUIRED");
 const records=await lookup(host,{all:true,verbatim:true});
 if(!records.length||records.some(r=>!publicIp(r.address)))throw Error("NON_PUBLIC_DNS_TARGET");
 return records[0];
}
async function fetchHtml(urlValue:string){
 const url=new URL(urlValue);
 if(url.protocol!=="https:"||url.username||url.password||url.port&&url.port!=="443")throw Error("HTTPS_PUBLIC_URL_REQUIRED");
 const pinned=await pinnedAddress(url.hostname);
 return await new Promise<string>((resolve,reject)=>{
  const req=https.request({protocol:"https:",hostname:url.hostname,port:443,path:url.pathname+url.search,method:"GET",headers:{"User-Agent":"BennieGrowthRadar/1.0 (+https://bennietay.com)","Accept":"text/html,application/xhtml+xml","Accept-Encoding":"identity"},timeout:8000,lookup:(_host,_opts,callback)=>callback(null,pinned.address,pinned.family)},res=>{
   // Redirects are intentionally rejected so every destination is independently validated.\n   if(res.statusCode!==200){res.resume();reject(Error("COMPETITOR_HTTP_STATUS"));return;}
   const type=String(res.headers["content-type"]||"").toLowerCase();
   if(!type.includes("text/html")&&!type.includes("application/xhtml+xml")){res.resume();reject(Error("COMPETITOR_NOT_HTML"));return;}
   const chunks:Buffer[]=[];let size=0;
   res.on("data",(chunk:Buffer)=>{size+=chunk.length;if(size>512*1024){req.destroy(Error("COMPETITOR_RESPONSE_TOO_LARGE"));return;}chunks.push(Buffer.from(chunk));});
   res.on("end",()=>resolve(Buffer.concat(chunks).toString("utf8")));
   res.on("error",reject);
  });
  req.on("timeout",()=>req.destroy(Error("COMPETITOR_TIMEOUT")));
  req.on("error",reject);req.end();
 });
}
function snapshot(html:string){
 const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"";
 const description=html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]||"";
 const h1=html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||"";
 const text=(html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim()).slice(0,1200);
 const clean=(v:string)=>v.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim().slice(0,300);
 const data={title:clean(title),description:clean(description),h1:clean(h1),visibleText:text};
 const hash=createHash("sha256").update(JSON.stringify(data)).digest("hex");
 return {hash,data};
}
export async function scanCompetitorWatchlists(db:SupabaseClient,limit=5){
 const {data,error}=await db.rpc("studio_businessos_competitor_watchlists");
 if(error||!Array.isArray(data))throw Error("COMPETITOR_WATCHLIST_UNAVAILABLE");
 const rows=(data as Watch[]).slice(0,Math.max(1,Math.min(limit,10)));
 let scanned=0,changed=0,blocked=0,failed=0;
 for(const watch of rows){
  let hash=watch.last_content_hash||createHash("sha256").update("unavailable").digest("hex"),summary="",status="ok";
  try{
   const html=await fetchHtml(watch.website_url);
   const snap=snapshot(html);hash=snap.hash;
   summary="Observed public website content changed. "+JSON.stringify(snap.data);
  }catch(error){
   const code=error instanceof Error?error.message:"COMPETITOR_SCAN_FAILED";
   status=code.includes("PUBLIC")||code.includes("HTTPS")||code.includes("DNS_TARGET")?"blocked":"failed";
   if(status==="blocked")blocked++;else failed++;
  }
  const saved=await db.rpc("studio_businessos_record_competitor_scan",{
   p_watchlist_id:watch.id,p_hash:hash,p_summary:summary,p_source_url:watch.website_url,p_status:status
  });
  if(saved.error||saved.data?.error){failed++;continue;}
  scanned++;if(saved.data?.changed)changed++;
 }
 return {scanned,changed,blocked,failed,limit:rows.length};
}
