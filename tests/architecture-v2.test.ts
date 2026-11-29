import test from "node:test";
import assert from "node:assert/strict";
import { publicSubscriptionAllowed } from "../src/lib/billingLifecycle.js";
const now = Date.parse("2026-11-29T00:00:00Z");
const future = "2026-11-30T00:00:00Z";
const past = "2026-11-28T00:00:00Z";
test("public subscription policies preserve explicit trial and handover differences", () => {
  assert.equal(publicSubscriptionAllowed({subscription_status:"active"}, {}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"past_due",subscription_grace_until:future}, {}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"past_due",subscription_grace_until:past}, {}, now), false);
  assert.equal(publicSubscriptionAllowed({subscription_status:"trialing",trial_ends_at:future}, {allowTrial:true}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"trialing",trial_ends_at:future}, {}, now), false);
  assert.equal(publicSubscriptionAllowed({subscription_status:"cancelled",handover_grace_until:future}, {allowHandover:true}, now), true);
  assert.equal(publicSubscriptionAllowed({subscription_status:"cancelled",handover_grace_until:future}, {}, now), false);
  assert.equal(publicSubscriptionAllowed({subscription_status:"past_due",subscription_grace_until:"invalid"}, {}, now), false);
});
