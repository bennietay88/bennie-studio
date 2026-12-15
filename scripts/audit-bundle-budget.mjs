import { readFileSync } from "node:fs";
import { gzipSync, brotliCompressSync } from "node:zlib";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dashboardEntries = [
  "src/components/DashboardLayout.tsx",
  "src/components/DashboardOverview.tsx",
  // The chart is mounted in the visible overview; include its lazy chunk in
  // the first-view budget even though it is a dynamic import in the manifest.
  "src/components/DashboardOverviewAreaChart.tsx",
];

export function collectJavaScriptClosure(manifest, roots) {
  const seen = new Set();
  const visit = (key) => {
    if (seen.has(key) || !manifest[key]) return;
    seen.add(key);
    for (const dependency of manifest[key].imports || []) visit(dependency);
  };
  for (const root of roots) {
    if (!manifest[root]) throw new Error(`Build manifest is missing required entry: ${root}`);
    visit(root);
  }
  return [...seen].filter((key) => manifest[key].file?.endsWith(".js"));
}

export function measureJavaScriptFiles(manifest, roots, distDirectory) {
  const files = collectJavaScriptClosure(manifest, roots).map((key) => manifest[key].file);
  const buffers = files.map((file) => readFileSync(path.join(distDirectory, file)));
  return {
    files,
    rawBytes: buffers.reduce((total, buffer) => total + buffer.length, 0),
    gzipBytes: buffers.reduce((total, buffer) => total + gzipSync(buffer).length, 0),
    brotliBytes: buffers.reduce((total, buffer) => total + brotliCompressSync(buffer).length, 0),
  };
}

// CI uses synthetic public configuration, while production embeds different
// public values. Reserve a small amount of headroom during CI without raising
// the production transfer limit or changing how the first-view graph is measured.
export function dashboardBudgetWithReserve(reserve = 0) {
  const bytes = Number(reserve);
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes >= 350_000) {
    throw new Error("Invalid dashboard bundle reserve");
  }
  return 350_000 - bytes;
}

export function auditBundleBudgets(manifest, distDirectory, {dashboardReserveBytes = 0} = {}) {
  const entries = Object.entries(manifest);
  const mainEntry = entries.find(([, entry]) => entry.name === "main" || /assets\/main-[^/]+\.js$/.test(entry.file || ""))?.[0];
  if (!mainEntry) throw new Error("Build manifest is missing the main frontend entry.");
  const initial = measureJavaScriptFiles(manifest, [mainEntry], distDirectory);
  const homepage = measureJavaScriptFiles(manifest, [mainEntry, "src/components/BrandLedLandingPage.tsx"], distDirectory);
  const privateShell = "src/components/PrivateDashboardRoutes.tsx";
  const dashboard = measureJavaScriptFiles(manifest, [mainEntry, ...dashboardEntries, ...(manifest[privateShell] ? [privateShell] : [])], distDirectory);
  const budgets = { initialGzipBytes: 200_000, dashboardGzipBytes: dashboardBudgetWithReserve(dashboardReserveBytes) };
  return {
    initial: { ...initial, budgetBytes: budgets.initialGzipBytes, withinBudget: initial.gzipBytes <= budgets.initialGzipBytes },
    // Report the entire first-view code closure, not only the entry bundle.
    homepage: { ...homepage, targetBytes: 150_000, withinTarget: homepage.gzipBytes <= 150_000 },
    dashboard: { ...dashboard, budgetBytes: budgets.dashboardGzipBytes, withinBudget: dashboard.gzipBytes <= budgets.dashboardGzipBytes },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const distDirectory = path.resolve("dist");
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path.join(distDirectory, ".vite/manifest.json"), "utf8"));
  } catch {
    console.error("Build manifest not found. Run `npm run build` before `npm run audit:bundle`.");
    process.exitCode = 1;
  }
  if (manifest) {
    try {
      const result = auditBundleBudgets(manifest, distDirectory, {dashboardReserveBytes: process.env.CI_DASHBOARD_HEADROOM_BYTES || 0});
      console.log(JSON.stringify(result, null, 2));
      if (!result.initial.withinBudget || !result.dashboard.withinBudget) process.exitCode = 1;
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
