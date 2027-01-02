import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const optionalQa = readFileSync(".github/workflows/feature-preview-order-qa.yml", "utf8");

test("Vercel only builds authorized main and release-candidate branches", () => {
  assert.deepEqual(vercel.git.deploymentEnabled, {
    "**": false,
    main: true,
    "release-candidate/**": true,
  });
  assert.deepEqual(vercel.crons.map((cron: { path: string }) => cron.path), [
    "/api/cron/sales-automation",
    "/api/internal/billing/process-cancellations",
    "/api/cron/website-audits",
    "/api/cron/seo-monthly-reports",
  ]);
  assert.ok(vercel.routes.some((route: { src?: string }) => route.src === "^/api(?:/(.*))?$"));
});

test("GitHub CI uses change-aware PR and main verification without duplicate development pushes", () => {
  assert.match(ci, /workflow_dispatch:/);
  const triggers = ci.split("\non:\n")[1]?.split("\npermissions:")[0] || "";
  assert.match(triggers, /^\s{2}pull_request:/m);
  assert.match(triggers, /push:\s*\n\s+branches:\s*\n\s+- main\s*$/);
  assert.doesNotMatch(triggers, /release-candidate\/\*\*|design\/\*\*|codex\/\*\*/);
  assert.match(ci, /concurrency:[\s\S]*?cancel-in-progress:\s*true/);
  assert.match(ci, /jobs:\s*\n\s+scope:/);
  assert.match(ci, /outputs:[\s\S]*?code_changed:/);
  assert.match(ci, /node scripts\/ci-scope\.mjs/);
  assert.match(ci, /git diff --no-renames --name-only/);
  const classify = (paths: string) => {
    const result = spawnSync(process.execPath, ["scripts/ci-scope.mjs"], { input: paths, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return Object.fromEntries(result.stdout.trim().split("\n").map(line => line.split("=")));
  };
  const docs = classify("README.md\n");
  assert.equal(docs.code_changed, "false");
  assert.equal(docs.sql_required, "false");
  const portfolio = classify("src/styles/demoDesigns.css\n");
  assert.equal(portfolio.browser_scope, "portfolio");
  assert.equal(portfolio.unit_scope, "visual");
  assert.equal(portfolio.sql_required, "false");
  assert.deepEqual(JSON.parse(portfolio.matrix), [1]);
  for (const paths of ["", "__full_regression__\n", "api/index.ts\n", "src/lib/permissions.ts\n", "src/styles/demoDesigns.css\npackage-lock.json\n", "supabase/migrations/new.sql\n", ".github/workflows/ci.yml\n"]) {
    const scope = classify(paths);
    assert.equal(scope.code_changed, "true");
    assert.equal(scope.browser_scope, "full");
    assert.equal(scope.unit_scope, "full");
    assert.equal(scope.sql_required, "true");
    assert.deepEqual(JSON.parse(scope.matrix), [1,2,3,4]);
  }
  const shard = ci.split("\n  browser-e2e-shard:\n")[1]?.split("\n  browser-e2e:\n")[0] || "";
  assert.match(shard, /needs: \[scope, verify\]/);
  assert.match(shard, /if: needs\.verify\.result == 'success' && needs\.scope\.outputs\.code_changed == 'true' && needs\.scope\.outputs\.unit_scope != 'wordpress' && needs\.scope\.outputs\.reused != 'true'/);
  assert.match(shard, /--project=chromium-desktop --project=mobile-chromium --shard=/);
  const gate = ci.split("\n  browser-e2e:\n")[1]?.split("\n  multi-site-sql:\n")[0] || "";
  assert.match(gate, /needs: \[scope, verify, browser-e2e-shard, multi-site-sql, secret-history\]/);
  assert.match(gate, /SECRET_RESULT: \$\{\{ needs\.secret-history\.result \}\}/);
  assert.match(gate, /test "\$SECRET_RESULT" = success/);
  assert.match(gate, /test "\$SECRET_RESULT" = skipped/);
  const secretHistory = ci.split("\n  secret-history:\n")[1]?.split("\n  verify:\n")[0] || "";
  assert.match(secretHistory, /--redact=100/);
  assert.match(secretHistory, /--log-opts="--all"/);
  assert.match(secretHistory, /--gitleaks-ignore-path=\/repo\/\.gitleaksignore/);
  assert.match(secretHistory, /exit "\$status"/);
  assert.doesNotMatch(secretHistory, /continue-on-error:\s*true/);
  assert.doesNotMatch(secretHistory, /actions\/upload-artifact/);
  assert.match(gate, /test "\$SCOPE_RESULT" = success/);
  assert.match(gate, /test "\$VERIFY" = success/);
  assert.match(gate, /test "\$BROWSER" = success/);
  assert.match(gate, /test "\$SQL_RESULT" = success/);
  assert.match(gate, /test "\$SQL_RESULT" = skipped/);
  const sql = ci.split("\n  multi-site-sql:\n")[1]?.split("\n  production-access-smoke:\n")[0] || "";
  assert.match(sql, /if: needs\.scope\.outputs\.sql_required == 'true' && needs\.scope\.outputs\.reused != 'true'/);
  assert.match(ci, /node scripts\/ci-reuse\.mjs "\$tree" "\$scope" "\$units" "\$sql"/);
  assert.match(gate, /Record successful PR tree verification/);
  assert.match(ci, /schedule:\s*\n\s*-\s*cron: '0 18 \* \* 0'/);
});

test("the separate preview-order QA workflow is manual-only to avoid duplicate pushes", () => {
  assert.match(optionalQa, /workflow_dispatch:/);
  assert.doesNotMatch(optionalQa, /^\s+push:/m);
});

 test("credential scan exceptions remain individually fingerprinted, with one reviewed synthetic fixture", () => {
  const exceptions = readFileSync(".gitleaksignore", "utf8").trim().split("\n");
  assert.equal(exceptions.length, 52);
  assert.equal(new Set(exceptions).size, 52);
  for(const entry of exceptions) assert.match(entry, /^[a-f0-9]{40}:[^:\r\n*?]+:generic-api-key:\d+$/);
  assert.equal(exceptions.filter(entry=>entry.startsWith("b1ea14a21dcbde4a1b87d9426743624644783ef3:prospects/tmp/")).length,49);
  assert.equal(exceptions.filter(entry=>entry==="a99d75b6e08ba8da49b2974f2f584885ea5bc24b:docs/optimisation/IMPLEMENTATION_STATUS.md:generic-api-key:26").length,1);
  assert.equal(exceptions.filter(entry=>entry==="fba1025a6466d261f4ce0deab80b866b938dd0fd:e2e/preview-conversion-review.spec.ts:generic-api-key:344").length,1);
  assert.equal(exceptions.filter(entry=>entry==="a0cc42d80eae60b236a0fc6ada716a591ec2aa7f:e2e/preview-conversion-review.spec.ts:generic-api-key:345").length,1);
});
