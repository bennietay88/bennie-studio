import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("Studio checkout entry points stamp business-line attribution into Stripe metadata", () => {
  const customer = read("server/customerCheckoutRoutes.ts");
  const publicCheckout = read("server/publicCheckoutRoutes.ts");
  const funnel = read("server/publicFunnelCheckoutRoutes.ts");
  assert.match(customer, /metadata:\s*\{[\s\S]{0,100}businessLine:\s*"bennie_studio"/);
  assert.match(customer, /subscription_data[\s\S]{0,240}businessLine:\s*"bennie_studio"/);
  assert.match(publicCheckout, /metadata:\s*\{[\s\S]{0,100}businessLine:\s*"bennie_studio"/);
  assert.match(publicCheckout, /subscription_data:\s*\{[\s\S]{0,180}businessLine:\s*"bennie_studio"/);
  assert.match(funnel, /metadata:\s*\{[\s\S]{0,100}businessLine:\s*"bennie_studio"/);
});

test("Studio finance receipts preserve business line and product attribution", () => {
  const webhook = read("server/stripeWebhookRoutes.ts");
  assert.match(webhook, /businessLine:\s*session\.metadata\?\.businessLine\s*\|\|\s*"bennie_studio"/);
  assert.match(webhook, /productSlug:\s*session\.metadata\?\.productSlug\s*\|\|\s*null/);
  assert.match(webhook, /businessLine:\s*invoice\.parent\?\.subscription_details\?\.metadata\?\.businessLine/);
  assert.match(webhook, /productSlug:\s*invoice\.parent\?\.subscription_details\?\.metadata\?\.productSlug/);
  assert.match(webhook, /businessLine:\s*"bennie_studio"/);
});
