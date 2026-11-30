import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
const routes = readFileSync(new URL("../server/publicCallBookingRoutes.ts", import.meta.url), "utf8");

test("public call booking lifecycle is registered through its domain module", () => {
  assert.match(api, /registerPublicCallBookingRoutes\(\{/);
  for (const dependency of ["supabaseAdmin", "validateBody", "buildAvailableSalesCallSlots", "isAllowedSalesCallSlot", "processDueSalesMessages"]) {
    assert.match(api, new RegExp(`${dependency}(?:,|\\s*:)`));
  }
  for (const route of [
    "/api/public/call-availability",
    "/api/public/call-bookings",
    "/api/public/call-bookings/:token",
    "/api/public/call-bookings/:token/reschedule",
    "/api/public/call-bookings/:token/cancel",
  ]) {
    assert.ok(routes.includes(route), `${route} remains registered by the module`);
  }
});

test("booking contracts retain rate limits, slot validation, conflict handling and private token lookup", () => {
  assert.match(routes, /keyPrefix: "call-availability"/);
  assert.match(routes, /keyPrefix: "call-bookings"/);
  assert.match(routes, /isAllowedSalesCallSlot\(startAt\)/);
  assert.match(routes, /error\?\.code === "23505"/);
  assert.match(routes, /confirmation_token/);
  assert.match(routes, /keyPrefix: "call-booking-reschedule"/);
  assert.match(routes, /keyPrefix: "call-booking-cancel"/);
  assert.match(routes, /res\.setHeader\("Cache-Control", "no-store"\)/);
  const privateRoutes = routes.slice(routes.indexOf('app.post("/api/public/call-bookings"'));
  assert.equal((privateRoutes.match(/Cache-Control", "private, no-store/g) || []).length, 4);
});
