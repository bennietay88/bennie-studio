import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const code=ts.transpileModule(readFileSync('server/localOperationsWorker.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
test('local worker only claims explicit preview jobs and commits previews without automatic preparation',async()=>{
 let claimed=0,completed=0;const timers=new Map();let seq=0;
 const job={id:'job-1',job_type:'website_audit',execution_policy:'local_only',business_id:null,attempts:1,max_attempts:3,locked_by:'lease-1',payload:{prospectId:'12345678-1234-4234-8234-123456789abc',url:'https://example.com',outreachAssetKind:'design',explicitPreviewInstruction:true,requestedBy:'22345678-1234-4234-8234-123456789abc',instructionId:'32345678-1234-4234-8234-123456789abc'}};
 const deps={
  'node:fs':{readFileSync:()=>JSON.stringify({enabled:true,concurrency:1,pollSeconds:30})},
  './jobQueue.js':{claimAsyncJob:async(_db,_id,_owner,policy,filter)=>{assert.equal(policy,'local_only');assert.equal(filter.outreachAssetKind,'design');assert.equal(filter.explicitPreviewInstruction,true);claimed++;return claimed===1?job:null},completeAsyncJob:async(_db,id,result)=>{assert.equal(id,'job-1');assert.equal(result.previewUrl,'https://app.example.test/p/s_token');completed++},failAsyncJob:async()=>assert.fail('unexpected failure')},
  './websiteAuditService.js':{createWebsiteAuditService:()=>({assertPublicAuditUrl:async()=>{},buildPreviewProfileFromWebsite:async()=>({})})},
  './prospectAssetJobs.js':{generateProspectDesign:async()=>({success:true,previewUrl:'https://app.example.test/p/s_token',aiCreditsUsed:0})},
  './localAuditFailure.mjs':{classifyLocalAuditFailure:()=>({code:'ERROR',statusCode:500})},
  './localWorkerMemory.mjs':{getWorkerMemoryAdmission:()=>({slots:1,reason:'one at a time'})},
 };
 let recoveries=0; const db={from:table=>{const q={select:()=>q,eq:()=>q,contains:()=>q,in:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:{id:job.payload.prospectId,domain:'example.com',website_status:'strong'},error:null}),then:resolve=>resolve({count:0,data:[],error:null})};assert.ok(['prospects','async_jobs'].includes(table));return q;},rpc:async name=>{if(name==='recover_local_design_jobs'){recoveries++;return {data:0,error:null}}if(name==='local_preview_routing_ready')return {data:true,error:null};if(name==='configure_local_internal_jobs')return {data:0,error:null};assert.fail(`unexpected RPC ${name}`)}};
 const exports={};runInNewContext(code,{exports,require:name=>Object.hasOwn(deps,name)?deps[name]:require(name),process:{env:{},cpuUsage:()=>({user:0,system:0})},URL,setTimeout:(fn,delay)=>{const id=++seq;timers.set(id,{fn,delay});return id},clearTimeout:id=>timers.delete(id),setInterval:()=>++seq,clearInterval:()=>{}});
 const worker=exports.createLocalOperationsWorker(db,'https://app.example.test');worker.start();
 try{await new Promise(resolve=>setImmediate(resolve));const first=[...timers].find(([,v])=>v.delay===0);assert.ok(first);timers.delete(first[0]);first[1].fn();for(let i=0;i<20&&completed===0;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(recoveries,1);assert.equal(completed,1);assert.equal(claimed,1);const next=[...timers].find(([,v])=>v.delay===30000);assert.ok(next);}
 finally{worker.close()}
});
