import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

test("private route requires the authenticated profile identity", () => {
  const source = readFileSync("src/components/ProtectedRoute.tsx", "utf8");
  assert.match(source, /!profile \|\| profile\.uid !== user\.id/);
  assert.match(source, /business\?\.id !== profile\.businessId/);
});

test("dashboard shell uses authenticated business context instead of repeating account lookups", () => {
  const source = readFileSync("src/components/DashboardLayout.tsx", "utf8");
  assert.match(source, /authBusiness\?\.id === profile\.businessId/);
  assert.doesNotMatch(source, /\.from\("(profiles|businesses)"\)|supabase\.auth\.getUser/);
  assert.match(source, /if \(role !== "super_admin"\) return/);
});

test("feature snapshots are isolated by user and business and fallback pricing reads are conditional", () => {
  const source = readFileSync("src/hooks/useFeatures.ts", "utf8");
  assert.match(source, /JSON\.stringify\(\[profile\.uid, profile\.businessId\]\)/);
  assert.match(source, /snapshot\?\.scope === scopeKey/);
  assert.match(source, /return \(\) => \{ active = false; \}/);
  assert.match(source, /else \{\s*const plansFallbackRes = await supabase/);
});
