import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveIntegrationSecret,validIntegrationSecret,sameStripeAccount,requiresAal2ForIntegrationSecretWrite,verifyHostingerMailApiToken} from "../server/runtimeIntegrationSecrets.js";
import {requiresAal2ForHostingerWebhookSetup} from "../server/hostingerMailRoutes.js";
import {selectHostingerMailbox} from "../server/hostingerMailApi.js";
test("live Stripe registry rejects test keys and account mismatches",()=>{
  assert.equal(validIntegrationSecret("STRIPE_SECRET_KEY","sk_test_example_123456"),false);
  assert.equal(validIntegrationSecret("STRIPE_SECRET_KEY","sk_live_example_123456"),true);
  assert.equal(sameStripeAccount("acct_A","acct_B"),false);
  assert.equal(sameStripeAccount("acct_A","acct_A"),true);
});
test("preview never reads live Vault; unavailable Vault retains deployment fallback",async()=>{
  const env={VERCEL_ENV:"preview",STRIPE_SECRET_KEY:"sk_test_example_123456"};
  let calls=0;const store={from:()=>null,rpc:async()=>{calls++;return {data:null,error:{}};}};
  assert.equal(await resolveIntegrationSecret(store,"STRIPE_SECRET_KEY",env),env.STRIPE_SECRET_KEY);
  assert.equal(calls,0);
  assert.equal(await resolveIntegrationSecret(store,"STRIPE_SECRET_KEY",{VERCEL_ENV:"production",STRIPE_SECRET_KEY:"sk_live_example_123456"}),"sk_live_example_123456");
  assert.equal(calls,1);
});

test("AAL2 exception applies only to Hostinger API token rotate/save",()=>{
  assert.equal(requiresAal2ForIntegrationSecretWrite("HOSTINGER_MAIL_API_TOKEN","rotate"),false);
  assert.equal(requiresAal2ForIntegrationSecretWrite("HOSTINGER_MAIL_API_TOKEN","adopt"),true);
  assert.equal(requiresAal2ForIntegrationSecretWrite("HOSTINGER_MAIL_WEBHOOK_SECRET","rotate"),true);
  assert.equal(requiresAal2ForIntegrationSecretWrite("STRIPE_SECRET_KEY","rotate"),true);
  assert.equal(requiresAal2ForIntegrationSecretWrite("RESEND_WEBHOOK_SECRET","rotate"),true);
  assert.equal(requiresAal2ForIntegrationSecretWrite("HOSTINGER_MAIL_API_TOKEN","reset"),true);
  assert.equal(requiresAal2ForIntegrationSecretWrite("HOSTINGER_MAIL_API_TOKEN","verify"),true);
});

test("Hostinger webhook setup AAL2 gate is on by default and only disabled by explicit recovery flag",()=>{
  assert.equal(requiresAal2ForHostingerWebhookSetup({}),true);
  assert.equal(requiresAal2ForHostingerWebhookSetup({HOSTINGER_WEBHOOK_SETUP_REQUIRE_AAL2:"true"}),true);
  assert.equal(requiresAal2ForHostingerWebhookSetup({HOSTINGER_WEBHOOK_SETUP_REQUIRE_AAL2:"false"}),false);
  assert.equal(requiresAal2ForHostingerWebhookSetup({HOSTINGER_WEBHOOK_SETUP_REQUIRE_AAL2:"0"}),true);
});
test("Hostinger repair reuses paused webhook, stores secret, then activates it",()=>{
  const routes=readFileSync(new URL("../server/hostingerMailRoutes.ts",import.meta.url),"utf8");
  assert.match(routes,/\(item\)\s*=>\s*item\.url === webhookUrl\)\s*\|\|\s*null/);
  assert.match(routes,/if \(!secret && webhook\.status === "active"\)[\s\S]*?updateHostingerWebhookStatus\(token, mailbox\.resourceId, webhook\.id, "paused"\)/);
  assert.match(routes,/await saveWebhookSecret\(secret, req\.user\.id\);[\s\S]*?updateHostingerWebhookStatus\(token, mailbox\.resourceId, webhook\.id, "active"\)/);
  assert.match(routes,/keyPrefix: "hostinger-webhook-setup"/);
  const api=readFileSync(new URL("../server/hostingerMailApi.ts",import.meta.url),"utf8");
  assert.match(api,/events: \["message\.received"\],[\s\S]*?status: "paused"/);
  assert.match(routes,/await saveWebhookSecret\(secret, req\.user\.id\);[\s\S]*?updateHostingerWebhookStatus\(token, mailbox\.resourceId, webhook\.id, "active"\)/);
});

test("Hostinger inbox and webhook select a single API-token mailbox without legacy SMTP credentials",()=>{
  const mailbox={resourceId:"AC123456",address:"hello@bennietay.com"};
  assert.equal(selectHostingerMailbox([mailbox]).resourceId,mailbox.resourceId);
  assert.equal(selectHostingerMailbox([mailbox],"hello@bennietay.com").resourceId,mailbox.resourceId);
  assert.throws(()=>selectHostingerMailbox([mailbox],"other@example.com"),/HOSTINGER_MAILBOX_NOT_AUTHORIZED/);
  assert.throws(()=>selectHostingerMailbox([mailbox,{resourceId:"AC654321",address:"other@example.com"}]),/HOSTINGER_MAILBOX_SELECTION_REQUIRED/);
});
test("Hostinger routes only read legacy SMTP settings for multiple mailbox disambiguation",()=>{
  const routes=readFileSync(new URL("../server/hostingerMailRoutes.ts",import.meta.url),"utf8");
  const webhook=readFileSync(new URL("../server/hostingerMailWebhook.ts",import.meta.url),"utf8");
  assert.match(routes,/if \(account\.mailboxes\.length > 1\)[\s\S]*?loadHostingerSettings\(\)/);
  assert.match(webhook,/if \(!mailboxAddress && account\.mailboxes\.length > 1\)[\s\S]*?loadHostingerSettings\(\)/);
  assert.match(webhook,/hostinger_webhook_sync_failed/);
});

test("Hostinger webhook logs upstream HTTP status and safe provider code without credentials",()=>{
  const webhook=readFileSync(new URL("../server/hostingerMailWebhook.ts",import.meta.url),"utf8");
  assert.match(webhook,/error instanceof HostingerMailApiError/);
  assert.match(webhook,/providerStatus: apiError\.status/);
  assert.match(webhook,/providerCode: providerCode \|\| "PROVIDER_ERROR"/);
  assert.match(webhook,/providerCode = apiError && \/\^\[A-Z0-9_\]\{1,80\}\$\/.test\(apiError.code\)/);
});

test("Hostinger Mail API token validation rejects general account tokens and accepts scoped Mail API tokens",async()=>{
  let requestUrl="",authorization="";
  const valid=await verifyHostingerMailApiToken("agentic-mail-token",async (url,init)=>{
    requestUrl=String(url);
    authorization=String(new Headers(init?.headers).get("authorization"));
    return new Response(JSON.stringify({data:{mailboxes:[{resourceId:"AC123456",address:"hello@bennietay.com"}]}}),{status:200});
  });
  assert.equal(requestUrl,"https://api.mail.hostinger.com/api/v1/me");
  assert.equal(authorization,"Bearer agentic-mail-token");
  assert.deepEqual(valid,{ok:true,status:200,mailboxCount:1});
});
test("Hostinger Mail API token validation returns explicit unauthorized and mailbox-scope failures",async()=>{
  const unauthorized=await verifyHostingerMailApiToken("wrong-token",async()=>new Response(JSON.stringify({error:"unauthorized"}),{status:401}));
  assert.deepEqual(unauthorized,{ok:false,status:401,reason:"provider_rejected"});
  const forbidden=await verifyHostingerMailApiToken("wrong-scope",async()=>new Response(JSON.stringify({error:"forbidden"}),{status:403}));
  assert.deepEqual(forbidden,{ok:false,status:403,reason:"provider_rejected"});
  const empty=await verifyHostingerMailApiToken("no-mailboxes",async()=>new Response(JSON.stringify({data:{mailboxes:[]}}),{status:200}));
  assert.deepEqual(empty,{ok:false,status:403,reason:"empty_mailbox_scope"});
});

test("Hostinger Mail API token validation fails closed for provider outages and invalid responses",async()=>{
  const unavailable=await verifyHostingerMailApiToken("network-failure",async()=>{throw new Error("offline");});
  assert.deepEqual(unavailable,{ok:false,status:0,reason:"network_error"});
  const malformed=await verifyHostingerMailApiToken("bad-response",async()=>new Response(JSON.stringify({data:{}}),{status:200}));
  assert.deepEqual(malformed,{ok:false,status:502,reason:"unexpected_response"});
  const upstream=await verifyHostingerMailApiToken("provider-failure",async()=>new Response("temporarily unavailable",{status:503}));
  assert.deepEqual(upstream,{ok:false,status:503,reason:"provider_rejected"});
});
