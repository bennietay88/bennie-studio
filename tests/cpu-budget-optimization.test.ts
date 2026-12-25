import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("growth analytics are loaded on demand, not on every dashboard visit", () => {
  const source = readFileSync("src/components/SuperAdmin/StudioGrowthPanel.tsx", "utf8");
  assert.doesNotMatch(source, /React\.useEffect\(\(\)=>\{void load\(\);\},\[load\]\)/);
  assert.match(source, /Load growth data/);
  assert.match(source, /Planning and research tools remain available without background analytics requests/);
});

test("daily operations coalesces realtime refreshes and defers hidden-tab work", () => {
  const source = readFileSync("src/components/SuperAdmin/DailyOperations.tsx", "utf8");
  assert.match(source, /createCoalescedRefresh\(load, \(\) => document\.visibilityState !== "hidden"\)/);
  assert.match(source, /controller\.notify/);
  assert.match(source, /controller\.dispose\(\)/);
  assert.match(source, /document\.removeEventListener\("visibilitychange"/);
});

test("daily monetisation reuses only a complete growth snapshot", () => {
  const source = readFileSync("server/salesAutomationRoutes.ts", "utf8");
  assert.match(source, /if\(!snapshot\.partial\)dailyGrowthSnapshot=snapshot/);
  assert.match(source, /studioMonetisationSnapshot\(supabaseAdmin,monetisationAt,dailyGrowthSnapshot\)/);
});
