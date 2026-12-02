import { performance } from "node:perf_hooks";
import { fixtureOrigin, percentile } from "./p1-benchmark-guard.mjs";

const origin = await fixtureOrigin();
const total = 60;
const concurrency = 6;
const paths = ["/", "/pricing", "/api/public/site-config"];
const results = Object.fromEntries(paths.map(path => [path, []]));
let next = 0;
await Promise.all(Array.from({length:concurrency}, async () => {
  while (true) {
    const index = next++;
    if (index >= total) break;
    const path = paths[index % paths.length];
    const start = performance.now();
    try {
      const response = await fetch(origin + path, {redirect:"error",signal:AbortSignal.timeout(10000)});
      await response.arrayBuffer();
      results[path].push({status:response.status, ms:performance.now()-start});
    } catch {
      results[path].push({status:0, ms:performance.now()-start});
    }
  }
}));
const report = Object.entries(results).map(([path, rows]) => ({
  path, requests:rows.length, failures:rows.filter(r=>r.status!==200).length,
  p50Ms:percentile(rows.map(r=>r.ms),0.5), p95Ms:percentile(rows.map(r=>r.ms),0.95),
}));
console.log(JSON.stringify({environment:"local synthetic fixture",concurrency,report},null,2));
if(report.some(row=>row.failures))process.exitCode=1;
