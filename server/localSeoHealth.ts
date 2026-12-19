import type {Express,RequestHandler} from "express";
import {homedir} from "node:os";
import {join} from "node:path";
import {mkdirSync,readFileSync,writeFileSync,renameSync} from "node:fs";
import {randomUUID,createHash} from "node:crypto";
const hosts=["bennietay.com","www.bennietay.com","resources.bennietay.com","app.bennietay.com","portfolio.bennietay.com","web.bennietay.com","sitesprint.bennietay.com"];
const origins=hosts.filter(h=>!h.startsWith("www.")).map(h=>"https://"+h);
const cap=2500;
type Item={url:string;source:string};
export type SeoRow=Item&{status:number|null;issues:string[];redirect:string|null;title:string;canonical:string|null;links:string[];checkedAt:string};
type Run={id:string;startedAt:string;queue:Item[];rows:SeoRow[];capped:boolean};
export type RecoveryItem={url:string;eligible:boolean;reason:string;importedAt:string;lastCrawled?:string;decision:"review"|"restore"|"redirect"|"retain_404"|"fix_link";target:string;note:string;updatedAt:string};
type Store={version:1;recovery?:RecoveryItem[];run:Run|null;history:{date:string;checked:number;errors:number;redirects:number;pending:number}[]};
export function publicSeoUrl(raw:string,base?:string):string|null{
 try{const u=new URL(raw,base);if(!["https:","http:"].includes(u.protocol)||!hosts.includes(u.hostname)||u.port||u.username||u.password||u.search||u.pathname.length>600||!/^\/[a-zA-Z0-9/_%.~-]*$/.test(u.pathname)||/%(?:2f|5c|25|00|2e)/i.test(u.pathname)||/^\/(?:admin|api|go|r|download|checkout|account|dashboard|auth|login|logout|unsubscribe|wp-admin|wp-login|customer|portal)(?:[/.]|$)/i.test(u.pathname))return null;u.hash="";return u.href;}catch{return null;}
}
export function recoveryImport(raw:string,prior:RecoveryItem[]=[]):RecoveryItem[]{
 const now=new Date().toISOString(),items=new Map(prior.map(x=>[x.url,x]));
 for(const line of raw.split(/\r?\n/))for(const match of line.matchAll(/https?:\/\/[^\s"',<>]+/gi)){
  try{
   const u=new URL(match[0]);if(!["http:","https:"].includes(u.protocol)||u.username||u.password||!(u.hostname==="bennietay.com"||u.hostname.endsWith(".bennietay.com")))continue;
   // Never persist query values, fragments or credentials from historical URLs.
   const clean=publicSeoUrl(u.href);const display=clean||u.origin+u.pathname.slice(0,600)+(u.search?"?[query omitted "+createHash("sha256").update(u.search).digest("hex").slice(0,16)+"]":"");
   const lastCrawled=line.match(/(?:,|\t)\s*"?([0-9]{4}-[0-9]{2}-[0-9]{2})"?\s*$/)?.[1];
   const old=items.get(display);if(old){if(lastCrawled&&(!old.lastCrawled||lastCrawled>old.lastCrawled))items.set(display,{...old,lastCrawled});continue;}if(items.size>=5000)continue;
   items.set(display,{url:display,eligible:!!clean,reason:clean?"":"Excluded from automated requests: private, unsupported, query-bearing or unknown host",importedAt:now,...(lastCrawled?{lastCrawled}:{}),decision:"review",target:"",note:"",updatedAt:now});
  }catch{/* malformed URLs are not requested */}
 }
 return [...items.values()];
}
export function recoveryEvidence(item:RecoveryItem,rows:SeoRow[]|Map<string,SeoRow>){
 if(!item.eligible)return "excluded";
 const lookup=rows instanceof Map?rows:new Map(rows.map(r=>[r.url,r])),source=lookup.get(item.url);
 if(!source||source.status===null||source.issues.includes("unavailable")||source.issues.includes("body_limit"))return "unverified";
 if(item.decision==="retain_404"&&item.note.trim()&&[404,410].includes(source.status))return "intentional_removal";
 if(item.decision==="redirect"&&item.target&&[301,308].includes(source.status)&&source.redirect===item.target){
  const target=lookup.get(item.target);if(target?.status===200&&!target.issues.some(x=>["noindex_review","canonical_review","missing_canonical","missing_title","body_limit","unavailable"].includes(x)))return "redirect_verified";
 }
 if(source.status===200&&item.decision==="restore"&&!source.issues.some(x=>["noindex_review","canonical_review","missing_canonical","missing_title","body_limit","unavailable"].includes(x)))return "restored_http";
 if(source.status===200)return "http_200_review";
 if(source.status>=300&&source.status<400)return "redirect_review";
 return "open_error";
}
export function updateRecovery(items:RecoveryItem[],input:any):RecoveryItem[]{
 const item=items.find(x=>x.url===input.url);if(!item)throw Error("Unknown URL");
 if(!["review","restore","redirect","retain_404","fix_link"].includes(input.decision))throw Error("Invalid decision");
 const note=typeof input.note==="string"?input.note.trim().slice(0,1000):"";
 const target=input.decision==="redirect"?publicSeoUrl(String(input.target||"")):null;
 if(input.decision==="redirect"&&(!item.eligible||!target||target===item.url))throw Error("Provide a distinct public replacement URL");
 if(input.decision!=="review"&&!note)throw Error("Add the rationale before saving");
 return items.map(x=>x.url===item.url?{...x,decision:input.decision,target:target||"",note,updatedAt:new Date().toISOString()}:x);
}
const unique=(xs:Item[])=>[...new Map(xs.map(x=>[x.url,x])).values()];
export function seedSeoRun(raw=""):Run{
 const imports=raw.match(/https?:\/\/[^\s"',<>]+/g)||[];
 const queue=unique([...origins.flatMap(o=>["/","/robots.txt","/sitemap.xml"].map(p=>({url:o+p,source:"seed"}))),...imports.map(u=>publicSeoUrl(u)).filter((u):u is string=>!!u).map(url=>({url,source:"import"}))]);
 return {id:randomUUID(),startedAt:new Date().toISOString(),queue:queue.slice(0,cap),rows:[],capped:queue.length>cap};
}
function attr(tag:string,name:string){return tag.match(new RegExp("\\b"+name+"\\s*=\\s*[\"']([^\"']*)","i"))?.[1]||"";}
async function boundedBody(r:Response){const reader=r.body?.getReader();if(!reader)return {body:"",truncated:false};let size=0;const chunks:Uint8Array[]=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024000){await reader.cancel();return {body:"",truncated:true};}chunks.push(value);}return {body:Buffer.concat(chunks).toString("utf8"),truncated:false};}finally{reader.releaseLock();}}
export async function inspectSeo(item:Item,fetcher:typeof fetch=fetch):Promise<SeoRow>{
 const row:SeoRow={...item,status:null,issues:[],redirect:null,title:"",canonical:null,links:[],checkedAt:new Date().toISOString()};
 if(!publicSeoUrl(item.url)){row.issues.push("excluded_url");return row;}
 try{
 const r=await fetcher(item.url,{redirect:"manual",signal:AbortSignal.timeout(8000),headers:{"user-agent":"BennieStudioSEOHealth/1.0","accept":"text/html,application/xml,text/plain"}});
 row.status=r.status;
 if(r.status>=300&&r.status<400){const location=r.headers.get("location");row.redirect=location?publicSeoUrl(location,item.url):null;row.issues.push(row.redirect?"redirect":"redirect_target_unverified");await r.body?.cancel();return row;}
 if(r.status!==200){row.issues.push("http_"+r.status);await r.body?.cancel();return row;}
 const {body,truncated}=await boundedBody(r);if(truncated){row.issues.push("body_limit");return row;}
 const path=new URL(item.url).pathname;
 const links:string[]=[];
 if(path.endsWith("robots.txt")){for(const m of body.matchAll(/^sitemap:\s*(\S+)/gim))links.push(m[1]);if(!links.length)row.issues.push("sitemap_reference_missing");}
 else if(/<sitemapindex\b|<urlset\b/i.test(body)){for(const m of body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi))links.push(m[1].replaceAll("&amp;","&"));if(!links.length)row.issues.push("empty_sitemap");}
 else if(path.endsWith(".xml"))row.issues.push("invalid_sitemap_xml");
 else if((r.headers.get("content-type")||"").includes("text/html")||/<html\b/i.test(body)){
 row.title=(body.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]||"").trim().slice(0,250);
 const tags=body.match(/<(?:link|meta)\b[^>]*>/gi)||[];
 row.canonical=tags.filter(t=>/^<link/i.test(t)&&attr(t,"rel").toLowerCase()==="canonical").map(t=>attr(t,"href"))[0]||null;
 if(!row.title)row.issues.push("missing_title");
 if(!tags.some(t=>attr(t,"name").toLowerCase()==="description"&&attr(t,"content").trim()))row.issues.push("missing_description");
 if(!row.canonical)row.issues.push("missing_canonical");else if(publicSeoUrl(row.canonical,item.url)!==item.url)row.issues.push("canonical_review");
 if(/\bnoindex\b/i.test(r.headers.get("x-robots-tag")||"")||tags.some(t=>/^(robots|googlebot)$/i.test(attr(t,"name"))&&/\bnoindex\b/i.test(attr(t,"content"))))row.issues.push("noindex_review");
 if((body.match(/<h1(?:\s|>)/gi)||[]).length!==1)row.issues.push("h1_review");
 for(const t of body.match(/<a\b[^>]*>/gi)||[]){const href=attr(t,"href");if(href)links.push(href.replaceAll("&amp;","&"));}
 }
 const discovered=[...new Set(links.map(l=>publicSeoUrl(l,item.url)).filter((l):l is string=>!!l&&l!==item.url))];
 const limit=/<sitemapindex\b|<urlset\b/i.test(body)?cap:250;
 if(discovered.length>limit)row.issues.push("link_limit");
 row.links=discovered.slice(0,limit);
 return row;
 }catch{row.issues.push("unavailable");return row;}
}
export async function seoBatch(run:Run,fetcher:typeof fetch=fetch):Promise<Run>{
 const seen=new Set(run.rows.map(r=>r.url)),next=run.queue.filter(x=>!seen.has(x.url)).slice(0,8);
 const rows=await Promise.all(next.map(x=>inspectSeo(x,fetcher)));
 const queue=unique([...run.queue,...rows.flatMap(r=>[...r.links,...(r.redirect?[r.redirect]:[])].map(url=>({url,source:r.url})))]);
 return {...run,rows:[...run.rows,...rows],queue:queue.slice(0,cap),capped:run.capped||queue.length>cap||rows.some(r=>r.issues.includes("link_limit")||r.issues.includes("body_limit"))};
}
export function seoSummary(run:Run|null){
 const rows=run?.rows||[],lookup=new Map(rows.map(r=>[r.url,r]));
 const broken=rows.flatMap(r=>r.links.filter(u=>{const status=lookup.get(u)?.status;return status!==null&&status!==undefined&&status>=400;}).map(to=>({from:r.url,to,status:lookup.get(to)?.status})));
 const chains=rows.filter(r=>r.redirect&&lookup.get(r.redirect)?.redirect).map(r=>({from:r.url,via:r.redirect,to:lookup.get(r.redirect!)?.redirect}));
 return {checked:rows.length,ok:rows.filter(r=>r.status===200).length,errors:rows.filter(r=>r.status!==null&&r.status>=400).length,missing:rows.filter(r=>r.status===404).length,redirects:rows.filter(r=>r.status!==null&&r.status>=300&&r.status<400).length,unavailable:rows.filter(r=>r.status===null).length,pending:(run?.queue.length||0)-rows.length,broken:broken.slice(0,1000),chains:chains.slice(0,1000),capped:run?.capped||false};
}
const active=new Set<string>();
export function registerLocalSeoHealth({app,authenticate,dir=join(homedir(),".config","bennie-studio")}:{app:Express;authenticate:RequestHandler;dir?:string}){
 const route="/api/local-workspace/seo-health";
 const file=(id:string)=>{if(!/^[0-9a-f-]{36}$/i.test(id))throw Error("Invalid owner");return join(dir,"seo-health-"+id+".json");};
 const load=(id:string):Store=>{try{return JSON.parse(readFileSync(file(id),"utf8"));}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return {version:1,run:null,history:[]};throw e;}};
 const save=(id:string,s:Store)=>{mkdirSync(dir,{recursive:true,mode:0o700});const tmp=file(id)+"."+randomUUID();writeFileSync(tmp,JSON.stringify(s),{mode:0o600,flag:"wx"});renameSync(tmp,file(id));};
 const output=(s:Store)=>{const lookup=new Map((s.run?.rows||[]).map(r=>[r.url,r]));return {...s,recovery:(s.recovery||[]).map(item=>({...item,evidence:recoveryEvidence(item,lookup)})),summary:seoSummary(s.run)};};
 app.get(route,authenticate,(req:any,res)=>{try{return res.json(output(load(req.user.id)));}catch{return res.status(503).json({error:"SEO records unavailable."});}});
 app.post(route,authenticate,async(req:any,res)=>{const id=String(req.user.id);if(active.has(id))return res.status(409).json({error:"Crawl batch already running."});active.add(id);try{
 const s=load(id);const action=req.body?.action;
 if(action==="start"){if(typeof req.body.urls!=="string"||req.body.urls.length>300000)return res.status(400).json({error:"Provide up to 300 KB of URLs or CSV text."});if(s.run){const a=seoSummary(s.run);s.history=[{date:s.run.startedAt,checked:a.checked,errors:a.errors,redirects:a.redirects,pending:a.pending},...s.history].slice(0,30);}s.recovery=recoveryImport(req.body.urls,s.recovery||[]);s.run=seedSeoRun((s.recovery||[]).filter(x=>x.eligible).map(x=>x.url).join("\n"));}
 else if(action==="decision"){try{s.recovery=updateRecovery(s.recovery||[],req.body);}catch(e){return res.status(400).json({error:(e as Error).message});}}
 else if(action==="recheck"){
  const item=(s.recovery||[]).find(x=>x.url===req.body.url&&x.eligible);if(!item)return res.status(400).json({error:"URL is not eligible for automated checks."});
  if(!s.run)s.run=seedSeoRun("");
  const source=await inspectSeo({url:item.url,source:"recheck"});const rows=[source];
  const targets=[...new Set([item.target,source.redirect].filter((x):x is string=>!!x&&x!==item.url&&!!publicSeoUrl(x)))];
  for(const url of targets)rows.push(await inspectSeo({url,source:item.url}));
  const checked=new Set(rows.map(x=>x.url));const queue=unique([...rows.map(r=>({url:r.url,source:r.source})),...s.run.queue]);
  const retained=s.run.rows.filter(r=>!checked.has(r.url));const nextQueue=queue.slice(0,cap);const included=new Set(nextQueue.map(x=>x.url));
  s.run={...s.run,queue:nextQueue,rows:[...retained,...rows].filter(r=>included.has(r.url)),capped:s.run.capped||queue.length>cap};
 }
 else if(action==="batch"&&s.run){if(req.body.runId!==s.run.id)return res.status(409).json({error:"Run changed; refresh."});s.run=await seoBatch(s.run);}
 else return res.status(400).json({error:"Invalid crawl action."});
 save(id,s);return res.json(output(s));
 }catch{return res.status(503).json({error:"SEO crawl or local save unavailable."});}finally{active.delete(id);}});
}
