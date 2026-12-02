import test from "node:test";
import assert from "node:assert/strict";
import { collectStripePages } from "../server/platformMetricsRoutes.ts";
import { runCustomerAiQueued, isCustomerAiQueueAvailable } from "../src/lib/customerAiQueueClient.ts";
import { readFileSync } from "node:fs";
test("revenue pagination returns every active subscription and rejects repeated cursors",async()=>{
 const pages=await collectStripePages(async(cursor)=>cursor?{data:[{id:"b"}],has_more:false}:{data:[{id:"a"}],has_more:true});
 assert.deepEqual(pages,[{id:"a"},{id:"b"}]);
 await assert.rejects(collectStripePages(async()=>({data:[{id:"a"}],has_more:true})),/PAGINATION_DUPLICATE/);
});
test("shared AI client polls the durable result without a synchronous paid fallback",async()=>{
 const old=globalThis.fetch;const calls:string[]=[];
 try{
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   calls.push(String(input));
   if(String(input)==="/api/ai/queue-capability")return new Response(JSON.stringify({enabled:true}));
   if(String(input)==="/api/ai/generate-async"){assert.equal(JSON.parse(String(init?.body)).request_id,"r");return new Response(JSON.stringify({id:"j",requestId:"r",status:"queued"}),{status:202});}
   return new Response(JSON.stringify({id:"j",requestId:"r",status:"completed",result:{output:"persisted"}}));
  }) as typeof fetch;
  assert.equal(await isCustomerAiQueueAvailable("token"),true);
  assert.deepEqual(await runCustomerAiQueued({request_id:"r"},async()=>"token",{wait:async()=>{},maxPolls:2}),{output:"persisted"});
  assert.deepEqual(calls,["/api/ai/queue-capability","/api/ai/generate-async","/api/ai/requests/j"]);
 }finally{globalThis.fetch=old;}
});
test("ambiguous enqueue retries preserve request identity and never switch to synchronous",async()=>{
 const old=globalThis.fetch;let count=0;
 try{
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   assert.equal(String(input),"/api/ai/generate-async");assert.equal(JSON.parse(String(init?.body)).request_id,"r");count++;
   return new Response(JSON.stringify({error:"unavailable"}),{status:503});
  }) as typeof fetch;
  await assert.rejects(runCustomerAiQueued({request_id:"r"},async()=>"token",{wait:async()=>{}}),/unavailable/);
  assert.equal(count,3);
 }finally{globalThis.fetch=old;}
});
test("the runtime inventory and lazy notification boundary remain present",()=>{
 const graph=readFileSync("scripts/architecture-graph.mjs","utf8");
 assert.match(graph,/runtimeUnreachableCandidates/);
 assert.match(readFileSync("src/App.tsx","utf8"),/import\("\.\/components\/ui\/sonner"\)/);
 assert.doesNotMatch(readFileSync("src/contexts/AuthContext.tsx","utf8"),/^import \{ toast \}/m);
});
