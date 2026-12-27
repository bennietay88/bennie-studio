import assert from "node:assert/strict";
import test from "node:test";
import { isBusinessReadyForPaidPreviewCheckoutClaim } from "../src/lib/previewCheckoutActivation.ts";

const session = {
  customer: "cus_verified",
  subscription: "sub_verified",
};

test("paid checkout claim waits for the webhook to activate the matching business", () => {
  assert.equal(isBusinessReadyForPaidPreviewCheckoutClaim({
    status: "pending",
    subscription_status: "incomplete",
    stripe_customer_id: null,
    stripe_subscription_id: null,
  }, session), false);
});

test("paid checkout claim requires matching Stripe customer and subscription references", () => {
  assert.equal(isBusinessReadyForPaidPreviewCheckoutClaim({
    status: "active",
    subscription_status: "active",
    stripe_customer_id: "cus_other",
    stripe_subscription_id: "sub_verified",
  }, session), false);
  assert.equal(isBusinessReadyForPaidPreviewCheckoutClaim({
    status: "active",
    subscription_status: "active",
    stripe_customer_id: "cus_verified",
    stripe_subscription_id: "sub_other",
  }, session), false);
});

test("paid checkout claim becomes ready only after the matching webhook activation is persisted", () => {
  assert.equal(isBusinessReadyForPaidPreviewCheckoutClaim({
    status: "active",
    subscription_status: "active",
    stripe_customer_id: "cus_verified",
    stripe_subscription_id: "sub_verified",
  }, session), true);
});

test("trialing legacy subscription is accepted only when Stripe references match", () => {
  assert.equal(isBusinessReadyForPaidPreviewCheckoutClaim({
    status: "active",
    subscription_status: "trialing",
    stripe_customer_id: "cus_verified",
    stripe_subscription_id: "sub_verified",
  }, session), true);
});

test("past-due, canceled, and incomplete businesses cannot begin paid onboarding", () => {
  for (const subscription_status of ["incomplete", "past_due", "canceled", "unpaid"]) {
    assert.equal(isBusinessReadyForPaidPreviewCheckoutClaim({
      status: "active",
      subscription_status,
      stripe_customer_id: "cus_verified",
      stripe_subscription_id: "sub_verified",
    }, session), false);
  }
});
