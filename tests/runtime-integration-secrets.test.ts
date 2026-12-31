import test from "node:test";
import assert from "node:assert/strict";
import {resolveIntegrationSecret,validIntegrationSecret,sameStripeAccount,requiresAal2ForIntegrationSecretWrite} from "../server/runtimeIntegrationSecrets.js";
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
