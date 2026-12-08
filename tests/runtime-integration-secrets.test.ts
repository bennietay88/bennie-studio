import test from "node:test";
import assert from "node:assert/strict";
import {resolveIntegrationSecret,validIntegrationSecret,sameStripeAccount} from "../server/runtimeIntegrationSecrets.js";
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
