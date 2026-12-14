import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createInFlightRead} from "../server/inFlightRead.js";
import {createCoalescedRefresh} from "../src/lib/coalescedRefresh.js";
import {registerPublicSiteConfigRoutes} from "../server/publicSiteConfigRoutes.js";
import {studioGrowthSnapshot} from "../server/studioGrowth.js";
import {studioMonetisationSnapshot} from "../server/studioMonetisation.js";

test("concurrent global reads share one query, completed values and failures are not retained",async()=>{
 let calls=0;
 let resolve!: (value:number)=>void;
 const read=createInFlightRead(()=>{calls++;return new Promise<number>(r=>{resolve=r;});});
 const first=read(),second=read();assert.equal(first,second);
 await Promise.resolve();assert.equal(calls,1);resolve(7);assert.equal(await second,7);
 const third=read();assert.notEqual(third,first);await Promise.resolve();assert.equal(calls,2);resolve(9);assert.equal(await third,9);
 let attempts=0;const failing=createInFlightRead(async()=>{if(++attempts===1)throw Error("unavailable");return 3;});
 await assert.rejects(failing());assert.equal(await failing(),3);
});

test("realtime bursts collapse into one refresh; hidden updates remain dirty until visibility returns",async()=>{
 let calls=0,visible=true;
 let callback:(()=>void)|null=null;
 const scheduler=(fn:()=>void)=>{callback=fn;return ()=>{callback=null;};};
 const fire=()=>{const fn=callback;callback=null;assert.ok(fn);fn();};
 const controller=createCoalescedRefresh(async()=>{calls++;},()=>visible,scheduler);
 controller.notify();controller.notify();controller.notify();fire();await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(calls,1);
 visible=false;controller.notify();controller.notify();assert.equal(callback,null);
 visible=true;controller.visibilityChanged();fire();await Promise.resolve();await Promise.resolve();await Promise.resolve();assert.equal(calls,2);
 controller.notify();controller.dispose();assert.equal(callback,null);controller.notify();assert.equal(callback,null);
});

test("changes arriving during an active refresh are processed in a single follow-up",async()=>{
 let calls=0,release!:()=>void;
 let callback:(()=>void)|null=null;
 const controller=createCoalescedRefresh(()=>{calls++;return new Promise<void>(r=>{release=r;});},()=>true,fn=>{callback=fn;return ()=>{callback=null;};});
 const first=controller.refresh();await Promise.resolve();
 controller.notify();controller.notify();assert.equal(callback,null);assert.equal(calls,1);
 release();await first;assert.ok(callback);
 const next=controller.refresh();await Promise.resolve();assert.equal(calls,2);
 release();await next;assert.equal(callback,null);controller.dispose();
});

test("daily monetisation reuses all 19 complete growth metrics, querying only 12 additional counts",async()=>{
 const tables:string[]=[];
 const db={from(table:string){tables.push(table);const q:any={};for(const method of ["select","is","eq","in","gte","lte","not"])q[method]=()=>q;q.then=(resolve:any)=>Promise.resolve({count:2,error:null}).then(resolve);return q;}};
 const now=new Date("2026-12-14T12:00:00Z");
 const growth=await studioGrowthSnapshot(db,now);assert.equal(tables.length,19);assert.equal(growth.partial,false);
 const snapshot=await studioMonetisationSnapshot(db,now,growth);assert.equal(tables.length,31);
 assert.equal(snapshot.counts.pageViews,2);assert.equal(snapshot.counts.platformDraftArticles,2);assert.equal(snapshot.partial,false);
 const routes=readFileSync("server/salesAutomationRoutes.ts","utf8");
 assert.match(routes,/if\(!snapshot\.partial\)dailyGrowthSnapshot=snapshot/);
 assert.match(routes,/studioMonetisationSnapshot\(supabaseAdmin,dailyGrowthSnapshot\?new Date\(dailyGrowthSnapshot\.generatedAt\):new Date\(\),dailyGrowthSnapshot\)/);
});

test("public platform config is shared only for complete anonymous success and maintains field allowlist",async()=>{
 let handler:any,postsError=false,settingsError=false;
 const db={from(table:string){const q:any={};for(const method of ["select","in","eq","order","limit"])q[method]=()=>q;q.then=(resolve:any)=>Promise.resolve(table==="settings"?{data:[{id:"platform",content:{name:"Studio",maintenanceMode:false,privateField:"not public"}}],error:settingsError?{}:null}:{data:[],error:postsError?{}:null}).then(resolve);return q;}};
 registerPublicSiteConfigRoutes({get:(_path:string,_limit:any,fn:any)=>{handler=fn;}} as any,{supabaseAdmin:db,rateLimit:()=>()=>{}});
 const response=()=>{const headers=new Map<string,string>();const r:any={headers,statusCode:200,body:null,setHeader:(k:string,v:string)=>headers.set(k,v),status:(n:number)=>{r.statusCode=n;return r;},json:(body:any)=>{r.body=body;return r;}};return r;};
 const saved=process.env.E2E_TEST;delete process.env.E2E_TEST;
 try{
  const good=response();await handler({headers:{}},good);assert.equal(good.headers.get("Vercel-CDN-Cache-Control"),"public, s-maxage=30");assert.equal(good.headers.get("Cache-Control"),"public, max-age=30");assert.equal(good.body.platform.privateField,undefined);
  const auth=response();await handler({headers:{authorization:"Bearer test"}},auth);assert.equal(auth.headers.get("Cache-Control"),"private, no-store");assert.equal(auth.headers.has("Vercel-CDN-Cache-Control"),false);
  postsError=true;const partial=response();await handler({headers:{}},partial);assert.equal(partial.headers.get("Cache-Control"),"private, no-store");assert.equal(partial.headers.has("Vercel-CDN-Cache-Control"),false);
  settingsError=true;const failed=response();await handler({headers:{}},failed);assert.equal(failed.statusCode,500);assert.equal(failed.headers.has("Vercel-CDN-Cache-Control"),false);
 }finally{if(saved===undefined)delete process.env.E2E_TEST;else process.env.E2E_TEST=saved;}
});

test("growth metrics are explicitly requested and pricing retains a no-store response",()=>{
 const growth=readFileSync("src/components/SuperAdmin/StudioGrowthPanel.tsx","utf8");
 const pricing=readFileSync("server/publicCommercialRoutes.ts","utf8");
 assert.doesNotMatch(growth,/useEffect\(\(\)=>\{void load\(\);\}/);
 assert.match(growth,/Load growth data/);
 assert.match(pricing,/const readPricing=createInFlightRead/);
 assert.match(pricing,/res\.setHeader\("Cache-Control", "no-store"\);\s*const result=await readPricing/);
});
