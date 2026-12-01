import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildDashboardOverviewChart } from "../src/lib/dashboardOverviewChart.js";

test("dashboard overview chart preserves seven-day visits and lead values", () => {
  const chart = buildDashboardOverviewChart([
    { name: "Mon", fullDate: "2026-11-23", visits: 8, leads: 2 },
    { name: "Tue", fullDate: "2026-11-24", visits: 12, leads: 3 },
  ]);
  assert.equal(chart.points.length, 2);
  assert.equal(chart.points[0].visits, 8);
  assert.equal(chart.points[1].leads, 3);
  assert.equal(chart.points[0].x, 56);
  assert.equal(chart.points[1].x, 704);
  assert.equal(chart.points[1].visitsY, 20);
  assert.equal(chart.baseline, 258);
});

test("dashboard overview chart handles empty, zero, and malformed values", () => {
  assert.deepEqual(buildDashboardOverviewChart([]).points, []);
  const chart = buildDashboardOverviewChart([{ name: "Mon", visits: -5, leads: "bad" }]);
  assert.deepEqual(
    { visits: chart.points[0].visits, leads: chart.points[0].leads, visitsY: chart.points[0].visitsY },
    { visits: 0, leads: 0, visitsY: 258 },
  );
});

test("dashboard chart no longer bundles Recharts and exposes its metrics accessibly", () => {
  const component = readFileSync("src/components/DashboardOverviewAreaChart.tsx", "utf8");
  assert.doesNotMatch(component, /from ["']recharts["']/);
  assert.match(component, /aria-label="Visits and leads over the last seven days"/);
  assert.match(component, /<title>\{`\$\{point\.fullDate\}: \$\{point\.visits\} visits`\}<\/title>/);
});
