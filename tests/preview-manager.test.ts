import test from "node:test";
import assert from "node:assert/strict";
import {cleanupUnused,registerPreviewManager} from "../server/previewManager.js";

test("only unused drafts at least 14 days past expiry reach cleanup",async()=>{
 const now=Date.parse("2026-12-23T00:00:00Z");
 const base={expires:"2026-12-09T00:00:00Z",id:"due",revision:"v1"};
 const calls:any[]=[];
 await cleanupUnused({rpc:async(name:string,args:any)=>{
   if(name==="studio_previews")return {data:[base,{...base,converted:true},{...base,everViewed:"before renewal"},{...base,expires:"2026-12-09T00:00:01Z"},{...base,expires:null}]};
   calls.push(args);return {};
 }},now);
 assert.deepEqual(calls,[{target:"due",revision:"v1",act:"cleanup"}]);
});
test("manager never forwards customer requests or privileged actions",async()=>{
 let route:any;
 let role="client";
 registerPreviewManager({post:(_:any,_auth:any,h:any)=>route=h},()=>{},async()=>({role,status:"active"}),{rpc(){assert.fail("unexpected query")}});
 const res={set(){},sendStatus:(code:number)=>code};
 const req={user:{id:"test"},body:{target:"a".repeat(36),revision:"b".repeat(32),act:"list"}};
 assert.equal(await route(req,res),403);
 role="super_admin";
 for(const act of ["convert","cleanup","delete","renew","revoke"]){
   req.body.act=act;
   assert.equal(await route(req,res),400);
 }
});
