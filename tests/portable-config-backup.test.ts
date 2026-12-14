import test from "node:test";
import assert from "node:assert/strict";
import {sealConfig,openConfig,validateBackupEntries,deploymentAdoptionPlan,registerPortableConfigRoutes} from "../server/portableConfigBackup.js";
const phrase="test passphrase at least twenty characters";
const entries=[{kind:"setting" as const,key:"SALES_REPLY_TO",value:"test@example.invalid"},{kind:"ai" as const,key:"OPENAI_API_KEY",value:"fake-provider-value-123"}];
test("portable backup encrypts allowlisted configuration and rejects a wrong passphrase or tampering",async()=>{
  const e=await sealConfig(entries,phrase);
  assert.equal(JSON.stringify(e).includes("fake-provider-value-123"),false);
  assert.deepEqual(await openConfig(e,phrase),entries);
  await assert.rejects(openConfig(e,"different test passphrase long enough"));
  const tag=Buffer.from(e.tag,"base64");tag[0]^=1;
  await assert.rejects(openConfig({...e,tag:tag.toString("base64")},phrase));
});
test("portable backup rejects duplicate and bootstrap keys",()=>{
  assert.throws(()=>validateBackupEntries([entries[0],entries[0]]));
  assert.throws(()=>validateBackupEntries([{kind:"ai",key:"SUPABASE_SERVICE_ROLE_KEY",value:"fake-value-123456"}]));
});

test("deployment adoption considers only explicitly supported runtime config and preserves existing rows",()=>{
 const privateValue="f".repeat(32);
 const {rows,entries}=deploymentAdoptionPlan({OPENAI_API_KEY:privateValue,STRIPE_SECRET_KEY:"sk_test_"+"f".repeat(24),SALES_REPLY_TO:"reply@example.invalid",RESEND_FROM_EMAIL:"Studio <sender@example.invalid>",RESEND_WEBHOOK_SECRET:"whsec_"+"f".repeat(24),SUPABASE_SERVICE_ROLE_KEY:"b".repeat(32),CRON_SECRET:"c".repeat(32)},new Set(["RESEND_WEBHOOK_SECRET"]));
 assert.deepEqual(entries.map(e=>e.key),["OPENAI_API_KEY","SALES_REPLY_TO"]);
 assert.equal(rows.find(r=>r.key==="STRIPE_SECRET_KEY")?.status,"invalid");
 assert.equal(rows.find(r=>r.key==="RESEND_FROM_EMAIL")?.status,"invalid");
 assert.equal(rows.find(r=>r.key==="RESEND_WEBHOOK_SECRET")?.status,"existing");
 assert.ok(!rows.some(r=>r.key==="SUPABASE_SERVICE_ROLE_KEY"||r.key==="CRON_SECRET"));
 assert.ok(!JSON.stringify(rows).includes(privateValue));
 assert.ok(!JSON.stringify(rows).includes("reply@example.invalid"));
});
test("deployment adoption route is owner, MFA and quota protected; stage response contains names only",async()=>{
 const routes=new Map<string,any[]>();
 const auth=()=>{},owner=()=>{},limit=()=>{};
 const writes:any[]=[];
 const store={from:()=>{const q:any={select:()=>q,eq:()=>q,then:(resolve:any)=>Promise.resolve({data:[],error:null}).then(resolve)};return q;},rpc:async(name:string,args:any)=>{writes.push({name,args});return {error:null};}};
 const app={post:(path:string,...handlers:any[])=>routes.set(path,handlers)};
 registerPortableConfigRoutes(app as any,{authenticate:auth,superAdminOnly:owner,supabaseAdmin:store,rateLimit:()=>limit});
 const handlers=routes.get("/api/admin/environment-manager/portable/adopt-deployment")!;
 assert.deepEqual(handlers.slice(0,3),[auth,owner,limit]);
 const response=()=>{const r:any={code:200,payload:null,set:()=>r,status:(n:number)=>{r.code=n;return r;},json:(x:any)=>{r.payload=x;return r;}};return r;};
 const saved={...process.env};
 try{
  for(const k of ["OPENAI_API_KEY","DEEPSEEK_API_KEY","STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","RESEND_WEBHOOK_SECRET","HOSTINGER_MAIL_WEBHOOK_SECRET","RESEND_RECEIVING_API_KEY","SALES_REPLY_TO","RESEND_FROM_EMAIL"])delete process.env[k];
  process.env.VERCEL_ENV="production";delete process.env.E2E_TEST;
  process.env.OPENAI_API_KEY="f".repeat(32);
  const req:any={user:{id:"actor"},headers:{authorization:"Bearer a."+Buffer.from(JSON.stringify({sub:"actor",aal:"aal1"})).toString("base64url")+".b"},body:{mode:"preview"}};
  const denied=response();let passed=false;handlers[3](req,denied,()=>{passed=true;});assert.equal(denied.code,403);assert.equal(passed,false);
  req.headers.authorization="Bearer a."+Buffer.from(JSON.stringify({sub:"actor",aal:"aal2"})).toString("base64url")+".b";
  handlers[3](req,response(),()=>{passed=true;});assert.equal(passed,true);
  const preview=response();await handlers[4](req,preview);assert.equal(preview.payload.available,1);assert.ok(!JSON.stringify(preview.payload).includes(process.env.OPENAI_API_KEY!));assert.equal(writes.length,0);
  req.body={mode:"stage",confirm:"ADOPT DEPLOYMENT CONFIG"};
  const staged=response();await handlers[4](req,staged);assert.equal(staged.payload.count,1);assert.equal(writes[0].name,"restore_portable_app_config");assert.equal(writes[0].args.p_entries[0].value,process.env.OPENAI_API_KEY);assert.ok(!JSON.stringify(staged.payload).includes(process.env.OPENAI_API_KEY!));
 }finally{for(const k of Object.keys(process.env))if(!(k in saved))delete process.env[k];Object.assign(process.env,saved);}
});

test("Resend adoption stages a new encrypted account but never assigns a purpose or reveals the key",async()=>{
 const routes=new Map<string,any[]>();
 const calls:any[]=[];
 let exists=false;
 const db={from:()=>{const q:any={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:exists?{id:"existing-account"}:null,error:null})};return q;},rpc:async(name:string,args:any)=>{calls.push({name,args});return {data:{id:"staged-account"},error:null};}};
 registerPortableConfigRoutes({post:(p:string,...handlers:any[])=>routes.set(p,handlers)} as any,{authenticate:()=>{},superAdminOnly:()=>{},supabaseAdmin:db,rateLimit:()=>()=>{}});
 const handler=routes.get("/api/admin/environment-manager/portable/adopt-resend")![4];
 const response=()=>{const r:any={code:200,payload:null,status:(n:number)=>{r.code=n;return r;},json:(x:any)=>{r.payload=x;return r;}};return r;};
 const originalKey=process.env.RESEND_API_KEY,originalFrom=process.env.RESEND_FROM_EMAIL;
 try{
  process.env.RESEND_API_KEY="re_"+"f".repeat(32);
  process.env.RESEND_FROM_EMAIL="Bennie Studio <sender@example.invalid>";
  const req={body:{confirm:"STAGE RESEND FALLBACK"},user:{id:"actor"}};
  const result=response();await handler(req,result);
  assert.equal(result.payload.status,"staged");assert.equal(result.payload.assigned,false);
  assert.equal(calls.length,1);assert.equal(calls[0].name,"save_resend_provider_account");
  assert.equal(calls[0].args.p_account_id,null);assert.equal(calls[0].args.p_from_address,process.env.RESEND_FROM_EMAIL);assert.ok(!JSON.stringify(result.payload).includes(process.env.RESEND_API_KEY!));
  exists=true;const existing=response();await handler(req,existing);assert.equal(existing.payload.status,"already_staged");assert.equal(calls.length,1);
  process.env.RESEND_FROM_EMAIL="Invalid\nSender <sender@example.invalid>";const invalid=response();await handler(req,invalid);assert.equal(invalid.code,400);assert.equal(calls.length,1);
 }finally{if(originalKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=originalKey;if(originalFrom===undefined)delete process.env.RESEND_FROM_EMAIL;else process.env.RESEND_FROM_EMAIL=originalFrom;}
});
