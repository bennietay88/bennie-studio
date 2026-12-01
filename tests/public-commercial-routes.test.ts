import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
const routes = readFileSync(new URL("../server/publicCommercialRoutes.ts", import.meta.url), "utf8");

test("public commercial routes are registered with catalogue and market dependencies", () => {
  assert.match(api, /registerPublicCommercialRoutes\(\{/);
  assert.match(api, /refreshLaunchFlags, resolveOtcWaiver, commercialCurrencyForMarket/);
  assert.match(routes, /\/api\/public\/pricing/);
  assert.match(routes, /\/api\/public\/geo-pricing/);
});

test("public catalogue keeps approved products, recurring-only pricing and explicit cache behavior", () => {
  assert.match(routes, /"personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"/);
  assert.match(routes, /recurring_monthly_price/);
  assert.match(routes, /setupFee: globalWaiver \? 0/);
  assert.match(routes, /process\.env\.E2E_TEST === "true"/);
  assert.match(routes, /res\.setHeader\("Cache-Control", "no-store"\)/);
  assert.match(routes, /res\.setHeader\("Cache-Control", "private, max-age=300"\)/);
});
