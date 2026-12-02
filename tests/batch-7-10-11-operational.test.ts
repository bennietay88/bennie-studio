import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerCustomerAiQueueRoutes } from "../server/customerAiRequestQueue.ts";
test("AI request history is owner scoped, limited and excludes inaccessible projects and results",async()=>{
 const handlers:Record<string,any>={};const calls:any[]=[];
 const q:any={select:(s:string)=>{calls.push(["select",s]);return q;},eq:(k:string,v:string)=>{calls.push(["eq",k,v]);return q;},order:()=>q,limit:async(n:number)=>{assert.equal(n,12);return {data:[{id:"a",user_id:"u",request_id:"r",status:"completed",feature_key:"copy",project_id:"own"},{id:"b",user_id:"u",request_id:"r2",status:"completed",project_id:"foreign"}],error:null};}};
 const db={from:(s:string)=>{assert.equal(s,"customer_ai_requests");return q;}};
 const auth=()=>{};const app={get:(path:string,...rest:any[])=>handlers[path]=rest,post:()=>{}};
 registerCustomerAiQueueRoutes({app,supabaseAdmin:db,authenticate:auth,aiAccessGuard:()=>{},generate:async()=>{},rateLimit:()=>()=>{},getProfileForUser:async()=>({status:"active"}),assertBusinessAccess:async(_u:string,p:string)=>{if(p==="foreign")throw Error("denied");},handleAccessError:()=>{}} as any);
 const route=handlers["/api/ai/requests"];assert.equal(route[0],auth);
 let result:any;const response={setHeader:(k:string,v:string)=>{assert.equal(k,"Cache-Control");assert.equal(v,"private, no-store");},status:()=>response,json:(v:any)=>{result=v;}};
 await route.at(-1)({user:{id:"u"}},response);
 assert.deepEqual(calls[1],["eq","user_id","u"]);
 assert.ok(!calls[0][1].split(",").includes("result"));assert.ok(!calls[0][1].split(",").includes("payload"));
 assert.equal(result.requests.length,1);assert.equal(result.requests[0].id,"a");assert.equal(result.requests[0].result,null);
});
test("homepage avoids eager MotionConfig while other route trees retain reduced-motion preference",()=>{
 const main=readFileSync("src/main.tsx","utf8"),app=readFileSync("src/App.tsx","utf8");
 assert.doesNotMatch(main,/from "motion\/react"/);
 assert.match(app,/import\("\.\/components\/RouteMotionProvider"\)/);
 assert.equal((app.match(/<RouteMotionBoundary always>/g)||[]).length,2);
 assert.match(readFileSync("src/components/RouteMotionProvider.tsx","utf8"),/<MotionConfig reducedMotion="user">/);
 assert.match(readFileSync("src/lib/siteMotion.ts","utf8"),/prefers-reduced-motion: reduce/);
});
