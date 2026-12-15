import {chromium} from "@playwright/test";
import {fetchPinnedPublic} from "./fetchPinnedPublic.js";
import {createWebsiteAuditService} from "./websiteAuditService.js";
import type {SupabaseClient} from "@supabase/supabase-js";
import {z} from "zod";

export const LocalScreenshotInput=z.object({url:z.string().url().max(2048),viewport:z.enum(["desktop","mobile"])}).strict();
export const LocalPdfInput=z.object({title:z.string().min(1).max(200),body:z.string().min(1).max(48000)}).strict();
const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
export function printableDocument(title:string,body:string){
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'"><style>@page{size:A4;margin:18mm}body{font:11pt Arial,sans-serif;color:#172033;line-height:1.55}h1{font-size:23pt;line-height:1.15;margin:0 0 16pt}header{font-size:9pt;color:#667085;margin-bottom:20pt}main{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><header>BENNIE STUDIO · DOCUMENT DRAFT</header><h1>'+escape(title)+'</h1><main>'+escape(body)+'</main></body></html>';
}
export function createLocalDocumentTools(db:SupabaseClient){
 let busy=false;
 async function withBrowser<T>(work:(browser:Awaited<ReturnType<typeof chromium.launch>>)=>Promise<T>){
  if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("LOCAL_RUNTIME_REQUIRED");
  if(busy)throw Error("LOCAL_BROWSER_BUSY");busy=true;
  let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
  try{browser=await chromium.launch({headless:true,args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND"]});return await work(browser);}
  finally{try{await browser?.close();}finally{busy=false;}}
 }
 async function pdf(input:z.infer<typeof LocalPdfInput>){
  return withBrowser(async browser=>{
   const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:"block",offline:true});
   await context.route("**/*",route=>route.abort());
   const page=await context.newPage();
   await page.setContent(printableDocument(input.title,input.body),{waitUntil:"domcontentloaded",timeout:10000});
   return page.pdf({format:"A4",printBackground:true,preferCSSPageSize:true});
  });
 }
 async function screenshot(input:z.infer<typeof LocalScreenshotInput>){
  // Static view: only bounded DNS-pinned public HTTP requests. Never allow
  // Chromium to perform arbitrary direct network calls or execute website JS.
  const audit=createWebsiteAuditService(db);
  await audit.assertPublicAuditUrl(input.url);
  const fetched=await audit.fetchAuditResource(input.url,"GET");
  if(!fetched.response.ok||!/(text\/html|application\/xhtml\+xml)/i.test(fetched.response.headers.get("content-type")||""))throw Error("SCREENSHOT_SOURCE_UNAVAILABLE");
  const html=await fetched.response.text(),finalUrl=new URL(fetched.finalUrl);
  if(html.length>1500000)throw Error("SCREENSHOT_SOURCE_TOO_LARGE");
  return withBrowser(async browser=>{
   const viewport=input.viewport==="mobile"?{width:390,height:844}:{width:1440,height:1000};
   const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:"block",acceptDownloads:false,viewport});
   let resources=0,bytes=0;const deadline=Date.now()+22000;
   await context.route("**/*",async route=>{
    try{
     const url=new URL(route.request().url());
     if(url.href===finalUrl.href&&route.request().isNavigationRequest()&&route.request().resourceType()==="document"){
      return await route.fulfill({status:200,contentType:"text/html; charset=utf-8",headers:{"content-security-policy":"default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; script-src 'none'; frame-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'"},body:html});
     }
     if(route.request().method()!=="GET"||url.origin!==finalUrl.origin||!["stylesheet","image","font"].includes(route.request().resourceType())||++resources>25||Date.now()>deadline)return await route.abort();
     const response=await fetchPinnedPublic(url.href,"GET",Math.max(1,Math.min(4000,deadline-Date.now())));
     if(!response.ok){await response.body?.cancel();return await route.abort();}
     const type=response.headers.get("content-type")||"";
     if(!/^(text\/css|image\/(png|jpeg|webp|gif|avif)|font\/|application\/(font|x-font))/i.test(type)){await response.body?.cancel();return await route.abort();}
     const data=Buffer.from(await response.arrayBuffer());bytes+=data.length;if(bytes>12*1024*1024)return await route.abort();
     await route.fulfill({status:200,contentType:type,body:data});
    }catch{await route.abort().catch(()=>{});}
   });
   const page=await context.newPage();
   await page.goto(finalUrl.href,{waitUntil:"domcontentloaded",timeout:20000});
   await page.waitForLoadState("load",{timeout:6000}).catch(()=>{});
   return page.screenshot({type:"png",fullPage:false,timeout:10000});
  });
 }
 return {pdf,screenshot};
}
