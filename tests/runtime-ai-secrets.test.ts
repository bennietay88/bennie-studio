import test from "node:test";
import assert from "node:assert/strict";
import { resolveAiSecret,validAiSecret } from "../server/runtimeAiSecrets.js";
const fallback="fake-provider-fallback-123";
const vault="fake-vault-credential-123";
const db=(data:unknown,error:unknown=null)=>({from:()=>null,rpc:async()=>({data,error})});
test("production routes prefer a valid Vault credential and retain fallback when absent",async()=>{
  assert.equal(await resolveAiSecret(db(vault),"OPENAI_API_KEY",{VERCEL_ENV:"production",OPENAI_API_KEY:fallback}),vault);
  assert.equal(await resolveAiSecret(db(null),"OPENAI_API_KEY",{VERCEL_ENV:"production",OPENAI_API_KEY:fallback}),fallback);
  assert.equal(await resolveAiSecret(db(null,{}),"OPENAI_API_KEY",{VERCEL_ENV:"production",OPENAI_API_KEY:fallback}),fallback);
});
test("preview and test runs never retrieve production Vault credentials",async()=>{
  const blocked={from:()=>null,rpc:()=>{throw Error("must not call");}};
  assert.equal(await resolveAiSecret(blocked,"OPENAI_API_KEY",{VERCEL_ENV:"preview",OPENAI_API_KEY:fallback}),fallback);
  assert.equal(await resolveAiSecret(blocked,"OPENAI_API_KEY",{VERCEL_ENV:"production",E2E_TEST:"true",OPENAI_API_KEY:fallback}),fallback);
  assert.equal(validAiSecret("placeholder-key"),false);
});

test("DeepSeek resolves its own Vault entry and never substitutes another provider",async()=>{
  const requested:string[]=[];
  const store={from:()=>null,rpc:async(_name:string,args:{p_key:string})=>{requested.push(args.p_key);return {data:vault,error:null};}};
  assert.equal(await resolveAiSecret(store,"DEEPSEEK_API_KEY",{VERCEL_ENV:"production",DEEPSEEK_API_KEY:fallback}),vault);
  assert.deepEqual(requested,["DEEPSEEK_API_KEY"]);
  assert.equal(await resolveAiSecret(db("placeholder"),"DEEPSEEK_API_KEY",{VERCEL_ENV:"production",DEEPSEEK_API_KEY:fallback}),fallback);
});
