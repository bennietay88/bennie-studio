import {detectCountry} from "../src/lib/localProjectDiscovery.js";
const trimText=(s:unknown)=>String(s??"").replace(/<!\[CDATA\[/g,"").replace(/\]\]>/g,"").replace(/<[^>]{0,500}>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&#8211;/g,"–").replace(/&#8217;/g,"’").replace(/\s+/g," ").trim().slice(0,2400);
async function read(url:string) {
 const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(12000),headers:{Accept:"application/rss+xml, application/atom+xml, application/json"}});
 if(!res.ok||!res.body)throw Error("HTTP "+res.status);
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let size=0,body="";
 try{while(true){
  const {done,value}=await reader.read();if(done)break;
  size+=value.byteLength;if(size>2000000)throw Error("Feed too large");
  body+=decoder.decode(value,{stream:true});
 }}finally{await reader.cancel()}
 return body+decoder.decode();
}
function xmlValue(item:string,tag:string){
 const escaped=tag.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");
 const match=new RegExp("<"+escaped+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+escaped+">","i").exec(item);
 return trimText(match?.[1]||"");
}
export function wordpressListings(xml:string){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("Unsupported XML declaration");
 const rows=new Map<string,Record<string,string>>();
 for(const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
  const item=match[1];
  const url=xmlValue(item,"link");
  const title=xmlValue(item,"title");
  if(!/^https:\/\/jobs\.wordpress\.net\//i.test(url)||!title)continue;
  const brief=xmlValue(item,"description")||xmlValue(item,"content:encoded");
  const location=/(?:location|based in|eligible from|country)\s*[:–-]\s*([^.;]{2,80})/i.exec(brief)?.[1]?.trim()||"";
  const posted=xmlValue(item,"pubDate");
  rows.set(url,{url,source:"WordPress Jobs",title,brief,posted,location,country:detectCountry(location),listingStatus:"Unverified"});
  if(rows.size>=100)break;
 }
 if(!rows.size)throw Error("No RSS listings found");
 return [...rows.values()];
}
async function listings(){
 const api=new URL("https://jobicy.com/api/jobs");
 api.searchParams.set("count","100");
 api.searchParams.set("geo","usa,canada,europe,apac");
 api.searchParams.set("tag","wordpress,web design,website design,landing page,crm,dashboard,automation,elementor,web developer,redesign,subcontractor,quote system");
 api.searchParams.set("type","contract,part-time");
 api.searchParams.set("order","newest");
 const rows=await Promise.allSettled([
  read("https://jobs.wordpress.net/feed/").then(wordpressListings),
  read(api.toString()).then(text=>{
   const json=JSON.parse(text);
   if(json.success===false||!Array.isArray(json.jobs))throw Error("Jobicy public API unavailable");
   return json.jobs.slice(0,100).map((j:any)=>{
    const location=trimText(j.jobGeo);
    const min=Number(j.salaryMin),max=Number(j.salaryMax);
    const currency=trimText(j.salaryCurrency).toUpperCase();
    const period=trimText(j.salaryPeriod).toLowerCase();
    const compensation=Number.isFinite(min)&&min>0&&Number.isFinite(max)&&max>=min&&currency?(currency+" "+min.toLocaleString("en-US")+"–"+max.toLocaleString("en-US")):"";
    const deadline=j.expiryDate&&Number.isFinite(Date.parse(j.expiryDate))?new Date(j.expiryDate).toISOString().slice(0,10):"";
    const brief=[trimText(j.jobExcerpt||j.jobDescription),Array.isArray(j.jobIndustry)?j.jobIndustry.join(", "):"",Array.isArray(j.jobType)?j.jobType.join(", "):""].filter(Boolean).join(" · ");
    return {url:j.url,source:"Jobicy",sourceId:String(j.id),listingStatus:"Unverified",title:trimText(j.jobTitle),buyer:trimText(j.companyName),brief,posted:j.pubDate||"",deadline,location,country:detectCountry(location),compensation,compensationPeriod:period};
   });
  })
 ]);
 return {
  items:rows.flatMap((r)=>r.status==="fulfilled"?r.value:[]),
  unavailable:rows.flatMap((r,i)=>r.status==="rejected"?[[ "WordPress Jobs RSS","Jobicy public API"][i]]:[]),
  notices:["Jobicy publishes its public feed with an approximately three-hour delay; its feed covers the previous seven days.","Jobicy public API listings are linked to Jobicy as their original source."]
 };
}
let cache:ReturnType<typeof listings>|undefined,until=0;
export function projectFeed(){
 if(!cache||Date.now()>=until){cache=listings();until=Date.now()+60*60_000}
 return cache;
}

let statusCache=new Map<string,"Active"|"Closed"|"Unknown">();
let statusCacheUntil=0;
/** Free public status endpoint; synced no more than hourly and never with a paid bearer key. */
export async function checkJobicyStatuses(ids:string[]){
 const valid=[...new Set(ids.filter(id=>/^[1-9][0-9]*$/.test(id)))];
 if(!valid.length)return new Map<string,"Active"|"Closed"|"Unknown"|"Unverified">();
 if(Date.now()>=statusCacheUntil){
  for(let offset=0;offset<valid.length;offset+=100){
   const batch=valid.slice(offset,offset+100);
   const endpoint="https://jobicy.com/api/jobs/status?ids="+batch.join(",");
   const json=JSON.parse(await read(endpoint));
   if(json.success===false||!Array.isArray(json.jobs))throw Error("Jobicy status endpoint unavailable");
   for(const row of json.jobs){
    const id=String(row.id);
    const status=String(row.status).toLowerCase();
    if(batch.includes(id)&&["active","closed","unknown"].includes(status))statusCache.set(id,(status.charAt(0).toUpperCase()+status.slice(1)) as "Active"|"Closed"|"Unknown");
   }
  }
  statusCacheUntil=Date.now()+60*60_000;
 }
 return new Map(valid.map(id=>[id,statusCache.get(id)||"Unverified"]));
}
