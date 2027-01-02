import test from "node:test";
import assert from "node:assert/strict";
import { summarizeMrr } from "../server/platformMetricsRoutes.js";

test("MRR combines amounts only when every active customer is represented in one currency", () => {
  const result = summarizeMrr([
    { currency: "MYR", amount: 299 },
    { currency: "MYR", amount: 699 },
  ], 2);
  assert.equal(result.mrr, 998);
  assert.equal(result.currency, "MYR");
  assert.equal(result.averageRevenuePerUser, 499);
  assert.deepEqual(result.mrrByCurrency, [{ currency: "MYR", amount: 998 }]);
  assert.equal(result.unresolvedCustomers, 0);
});

test("MRR keeps different currencies separate and withholds the consolidated total", () => {
  const result = summarizeMrr([
    { currency: "MYR", amount: 299 },
    { currency: "SGD", amount: 149 },
    { currency: "GBP", amount: 99 },
  ], 3);
  assert.equal(result.mrr, null);
  assert.equal(result.currency, null);
  assert.equal(result.averageRevenuePerUser, null);
  assert.deepEqual(result.mrrByCurrency, [
    { currency: "GBP", amount: 99 },
    { currency: "MYR", amount: 299 },
    { currency: "SGD", amount: 149 },
  ]);
});

test("unresolved active subscriptions prevent an incomplete one-currency total", () => {
  const result = summarizeMrr([{ currency: "USD", amount: 99 }], 2, 1);
  assert.equal(result.mrr, null);
  assert.equal(result.averageRevenuePerUser, null);
  assert.equal(result.unresolvedCustomers, 1);
});

test("invalid currency amounts are not silently added to revenue", () => {
  const result = summarizeMrr([
    { currency: "USD", amount: 99 },
    { currency: "US", amount: 10 },
    { currency: "GBP", amount: Number.NaN },
  ], 3);
  assert.equal(result.mrr, null);
  assert.equal(result.unresolvedCustomers, 2);
  assert.deepEqual(result.mrrByCurrency, [{ currency: "USD", amount: 99 }]);
});
