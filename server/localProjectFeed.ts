import {detectCountry} from "../src/lib/localProjectDiscovery.js";
// Imported by the loopback worker only. Never request URLs supplied by a buyer.
const trimText=(s:unknown)=>String(s??"").replace(/<[^>]{0,500}>/g," ").replace(/&#128205;/g,"📍").replace(/&#127758;/g,"🌎").replace(/&#9201;/g,"⏱").replace(/&amp;/g,"&").replace(/&#8211;/g,"–").replace(/\s+/g," ").trim().slice(0,2400);
async function read(url:string) {
 const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(12000)});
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
export function wordpressListings(html:string){
 const links=new Map();
 for(const match of html.matchAll(/<a\b[^>]*?\bhref=["']((?:https:\/\/jobs\.wordpress\.net)?\/job\/[a-zA-Z0-9_-]+\/?)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  const url=new URL(match[1],"https://jobs.wordpress.net").href;
  const title=trimText(match[2]);
  if(!title||links.has(url))continue;
  const date=title.match(/\b[A-Z][a-z]+ \d{1,2}, \d{4}\b/)?.[0];
  const location=title.match(/🌎\\s*([^📍⏱]+)/)?.[1]?.trim()||"";\n  links.set(url,{url,source:"WordPress Jobs",title:title.split(/📍|🌎|⏱|Posted/)[0].slice(0,160),brief:title,posted:date||"",location,country:detectCountry(location)});
  if(links.size>=35)break;
 }
 if(!links.size)throw Error("No listing links found");
 return [...links.values()];
}
async function listings(){
 const rows=await Promise.allSettled([
  read("https://jobs.wordpress.net/").then(wordpressListings),
  read("https://jobicy.com/api/jobs?count=30&tag=wordpress&type=contract").then(text=>{
   const json=JSON.parse(text);
   if(!Array.isArray(json.jobs))throw Error("Feed unavailable");
   return json.jobs.slice(0,30).map((j:any)=>{\n    const location=trimText(j.jobGeo);\n    const min=Number(j.annualSalaryMin),max=Number(j.annualSalaryMax);\n    const currency=trimText(j.salaryCurrencyCode).toUpperCase();\n    const budget=Number.isFinite(min)&&min>0&&Number.isFinite(max)&&max>=min&&currency?("Annual salary: "+currency+" "+min.toLocaleString("en-US")+"–"+max.toLocaleString("en-US")):"";\n    return {url:j.url,source:"Jobicy",title:trimText(j.jobTitle),buyer:trimText(j.companyName),brief:trimText(j.jobExcerpt||j.jobDescription),posted:j.pubDate||"",location,country:detectCountry(location),budget,budgetCurrency:currency};\n   });
  })
 ]);
 return {items:rows.flatMap(r=>r.status==="fulfilled"?r.value:[]),unavailable:rows.flatMap((r,i)=>r.status==="rejected"?[["WordPress Jobs","Jobicy"][i]]:[])};
}
let cache:ReturnType<typeof listings>|undefined, until=0;
export function projectFeed(){
 if(!cache||Date.now()>=until){cache=listings();until=Date.now()+15*60000}
 return cache;
}
