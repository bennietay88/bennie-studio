import test from "node:test";
import assert from "node:assert/strict";
import {appConfigProfile,isProductionConfigProfile} from "../server/appConfigProfile.js";
import {resolveAiSecret} from "../server/runtimeAiSecrets.js";
import {resolveIntegrationSecret} from "../server/runtimeIntegrationSecrets.js";
test("alternative hosts require explicit production config profile, Vercel preview remains isolated",()=>{
 assert.equal(appConfigProfile({NODE_ENV:"production"}),"development");
 assert.equal(appConfigProfile({APP_CONFIG_PROFILE:"production",NODE_ENV:"development"}),"development");
 assert.equal(appConfigProfile({APP_CONFIG_PROFILE:"production",NODE_ENV:"production"}),"production");
 assert.equal(appConfigProfile({APP_CONFIG_PROFILE:"production",NODE_ENV:"production",VERCEL_ENV:"preview"}),"preview");
 assert.equal(appConfigProfile({APP_CONFIG_PROFILE:"production",NODE_ENV:"production",VERCEL:"1"}),"development");
 assert.equal(isProductionConfigProfile({VERCEL_ENV:"production",E2E_TEST:"true"}),false);
});
test("portable production can resolve app-managed AI and integration keys without host fallback",async()=>{
 const env={APP_CONFIG_PROFILE:"production",NODE_ENV:"production"};
 const names:string[]=[];
 const db={from:()=>null,rpc:async(name:string)=>{names.push(name);return {data:name==="get_app_ai_secret"?"f".repeat(32):("whsec_"+"f".repeat(24)),error:null};}};
 assert.equal(await resolveAiSecret(db,"OPENAI_API_KEY",env),"f".repeat(32));
 assert.equal(await resolveIntegrationSecret(db,"STRIPE_WEBHOOK_SECRET",env),("whsec_"+"f".repeat(24)));
 assert.deepEqual(names,["get_app_ai_secret","get_app_integration_secret"]);
 const preview={...env,VERCEL_ENV:"preview"};
 assert.equal(await resolveAiSecret(db,"OPENAI_API_KEY",preview),"");
 assert.equal(await resolveIntegrationSecret(db,"STRIPE_WEBHOOK_SECRET",preview),undefined);
 assert.equal(names.length,2);
});
