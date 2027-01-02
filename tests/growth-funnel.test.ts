import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_GROWTH_FUNNEL_COUNTS,
  formatGrowthFunnelCount,
  normalizeGrowthFunnelCounts,
} from "../src/lib/growthFunnel.ts";

test("growth funnel preserves real zero counts and distinguishes them from unavailable data", () => {
  const counts = normalizeGrowthFunnelCounts([
    { count: 0 },
    { count: 4 },
    { count: 2 },
    { count: 1 },
    { count: 0 },
  ]);

  assert.deepEqual(counts, {
    prospects: 0,
    previews: 4,
    enquiries: 2,
    proposals: 1,
    businessRecords: 0,
  });
  assert.equal(formatGrowthFunnelCount(0, false), "0");
  assert.equal(formatGrowthFunnelCount(4, false), "4");
  assert.equal(formatGrowthFunnelCount(null, false), "Data unavailable");
  assert.equal(formatGrowthFunnelCount(null, true), "…");
});

test("one failed or incomplete count query makes the snapshot unavailable instead of showing zeros", () => {
  const failed = normalizeGrowthFunnelCounts([
    { count: 18 },
    { count: 7 },
    { count: 5 },
    { count: 2 },
    { count: null, error: new Error("permission denied") },
  ]);
  assert.deepEqual(failed, EMPTY_GROWTH_FUNNEL_COUNTS);

  const incomplete = normalizeGrowthFunnelCounts([
    { count: 18 },
    { count: 7 },
    { count: 5 },
    { count: 2 },
  ]);
  assert.deepEqual(incomplete, EMPTY_GROWTH_FUNNEL_COUNTS);
});
