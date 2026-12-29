import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { auditBundleBudgets, collectJavaScriptClosure, dashboardBudgetWithReserve } from "../scripts/audit-bundle-budget.mjs";

test("bundle graph follows static imports once and includes the dashboard first-view chart", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "bennie-bundle-budget-"));
  try {
    await mkdir(path.join(directory, "assets"));
    const files = {
      "assets/main.js": "main entry",
      "assets/dashboard.js": "dashboard route",
      "assets/overview.js": "dashboard overview",
      "assets/chart.js": "visible chart",
      "assets/editor.js": "unvisited feature",
    };
    for (const [file, contents] of Object.entries(files)) {
      await writeFile(path.join(directory, file), contents);
    }
    const manifest = {
      main: { name: "main", file: "assets/main.js", imports: ["react"] },
      react: { file: "assets/react.js", imports: [] },
      dashboard: { file: "assets/dashboard.js", imports: ["main", "overview"] },
      overview: { file: "assets/overview.js", imports: ["main"], dynamicImports: ["chart", "editor"] },
      chart: { file: "assets/chart.js", imports: ["main"] },
      editor: { file: "assets/editor.js", imports: ["main"] },
    };
    // The synthetic manifest uses the same entry keys as Vite; route roots
    // are passed explicitly by the production audit.
    assert.deepEqual(collectJavaScriptClosure(manifest, ["main", "dashboard", "overview", "chart"]), [
      "main", "react", "dashboard", "overview", "chart",
    ]);
    assert.equal(collectJavaScriptClosure(manifest, ["main", "dashboard", "overview", "chart"]).includes("editor"), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("bundle audit uses gzip budgets for the initial entry and dashboard first view", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "bennie-bundle-budget-"));
  try {
    const files = ["main.js", "react.js", "ui.js", "head.js", "layout.js", "overview.js", "chart.js", "homepage.js", "private-shell.js"];
    for (const file of files) await writeFile(path.join(directory, file), "x".repeat(100));
    const manifest = {
      main: { name: "main", file: "main.js", imports: ["react", "ui", "head"], dynamicImports: ["src/components/DashboardLayout.tsx", "src/components/DashboardOverview.tsx", "src/components/BrandLedLandingPage.tsx", "src/components/PrivateDashboardRoutes.tsx"] },
      react: { file: "react.js" }, ui: { file: "ui.js" }, head: { file: "head.js" },
      "src/components/BrandLedLandingPage.tsx": { file: "homepage.js", imports: ["main"] },
      "src/components/PrivateDashboardRoutes.tsx": { file: "private-shell.js", imports: ["main"] },
      "src/components/DashboardLayout.tsx": { file: "layout.js", imports: ["main"] },
      "src/components/DashboardOverview.tsx": { file: "overview.js", imports: ["main"] },
      "src/components/DashboardOverviewAreaChart.tsx": { file: "chart.js", imports: ["main"] },
    };
    const result = auditBundleBudgets(manifest, directory);
    assert.equal(result.initial.gzipBytes > 0, true);
    assert.equal(result.dashboard.gzipBytes > result.initial.gzipBytes, true);
    assert.equal(result.dashboard.files.includes("chart.js"), true, "the dashboard audit includes the visible chart root");
    assert.equal(result.homepage.files.includes("homepage.js"), true);
    assert.equal(result.homepage.files.includes("private-shell.js"), false);
    assert.equal(result.dashboard.files.includes("private-shell.js"), true);
    assert.equal(result.initial.files.includes("homepage.js"), false);
    assert.equal(result.homepage.targetBytes, 150_000);
    assert.equal(result.initial.budgetBytes, 200_000);
    assert.equal(result.dashboard.budgetBytes, 350_000);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("production build creates and enforces the bundle manifest budgets", async () => {
  const [viteConfig, packageJson] = await Promise.all([
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  assert.match(viteConfig, /manifest:\s*true/);
  assert.match(packageJson, /"build":\s*"vite build && npm run package:growth-core && node scripts\/audit-bundle-budget\.mjs/);
  assert.match(packageJson, /"audit:bundle":\s*"node scripts\/audit-bundle-budget\.mjs"/);
});


test("fixture headroom reduces the allowed size without weakening the production limit", () => {
  assert.equal(dashboardBudgetWithReserve(), 350_000);
  assert.equal(dashboardBudgetWithReserve("1000"), 349_000);
  for (const value of [-1, 350_000, 1.5, "invalid"]) {
    assert.throws(() => dashboardBudgetWithReserve(value), /Invalid dashboard bundle reserve/);
  }
});

test("non-initial dashboard tools are dynamically imported, not static dependencies", async () => {
  const overview = await readFile(new URL("../src/components/DashboardOverview.tsx", import.meta.url), "utf8");
  const sales = await readFile(new URL("../src/components/SuperAdmin/SalesHome.tsx", import.meta.url), "utf8");
  assert.match(overview, /import\("\.\/CustomerOutcomes"\)/);
  assert.doesNotMatch(overview, /from "\.\/CustomerOutcomes"/);
  assert.match(overview, /import\("\.\.\/lib\/customerReportDownload"\)/);
  assert.match(overview, /opened && <React\.Suspense/);
  for (const module of ["LocalOutreachWorkerPanel", "StudioMonetisationPanel", "StudioGrowthPanel", "CommercialExecutionPanel", "ProspectEmailTemplateEditor"]) {
    assert.ok(sales.includes('import("./' + module + '")'));
    assert.ok(!sales.includes('from "./' + module + '"'));
  }
});
