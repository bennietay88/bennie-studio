import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

test("Billing exposes the existing server-verified cancellation request", () => {
  const source = readFileSync("src/components/Billing.tsx", "utf8");
  assert.match(source, /Request cancellation/);
  assert.match(source, /\/api\/subscription\/cancellation-request/);
  assert.match(source, /beforeMinimumTerm/);
  assert.match(source, /This does not automatically refund previous payments/);
});

test("paid checkout UI does not expose onboarding before activation is complete", () => {
  const page = readFileSync("src/components/CheckoutStatusPage.tsx", "utf8");
  const route = readFileSync("server/publicCheckoutRoutes.ts", "utf8");
  assert.match(route, /isBusinessReadyForPaidPreviewCheckoutClaim\(business, session\)/);
  assert.match(route, /activationPending: true/);
  assert.match(page, /90_000/);
  assert.match(page, /Do not pay again/);
  assert.match(page, /Check activation again/);
});
