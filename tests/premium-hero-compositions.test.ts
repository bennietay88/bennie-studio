import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { APPROVED_VARIANTS } from "../src/constants/designProfiles.ts";

const premiumVariants = [
  "hero_arch_frame",
  "hero_diagonal_cut",
  "hero_gradient_statement",
  "hero_asymmetric_float",
] as const;

test("premium hero compositions are registered as approved hero variants", () => {
  for (const variant of premiumVariants) assert.ok(APPROVED_VARIANTS.hero.includes(variant), variant);
});

test("premium hero package is exposed to plan entitlements and per-business admin grants", async () => {
  const [features, planEditor, admin] = await Promise.all([
    readFile(new URL("../src/hooks/useFeatures.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/components/PlanEditor.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/SuperAdminDashboard.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(features, /"premium_hero_compositions"/);
  assert.match(features, /customEnabledFeatures\s*\|\|\s*\[\]/);
  assert.match(planEditor, /Premium Hero Composition Studio/);
  assert.match(admin, /id: "premium_hero_compositions"/);
});

test("website editor gates premium variants while public renderer supports saved compositions", async () => {
  const [editor, renderer, component] = await Promise.all([
    readFile(new URL("../src/components/WebsiteEditor.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/WebsiteRenderer.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/PremiumHeroComposition.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(editor, /isFeatureEnabled\("premium_hero_compositions"\)/);
  assert.match(editor, /premiumHeroCompositionsEnabled \|\| !variant\.startsWith\("hero_"\)/);
  for (const variant of premiumVariants) assert.ok(renderer.includes(variant), variant);
  assert.match(component, /clip-path:polygon/);
  assert.match(component, /rounded-t-\[48%\]/);
  assert.match(component, /radial-gradient/);
});
