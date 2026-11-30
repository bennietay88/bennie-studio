import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("SEO audit status polling backs off and pauses while the tab is hidden", () => {
  const source = readFileSync(new URL("../src/modules/seo/components/SeoGrowthWorkspace.tsx", import.meta.url), "utf8");
  assert.match(source, /delayMs = 4_000/);
  assert.match(source, /Math\.min\(delayMs \* 2, 30_000\)/);
  assert.match(source, /document\.addEventListener\("visibilitychange"/);
  assert.match(source, /if \(!active \|\| document\.hidden\) return/);
  assert.match(source, /data\?\.latestAudit\?\.id, data\?\.latestAudit\?\.status/);
  assert.doesNotMatch(source, /setInterval\(\(\) => \{ void refresh\(\); \}, 4000\)/);
});
