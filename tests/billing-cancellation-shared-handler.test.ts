import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("both cancellation methods share one guarded implementation",()=>{
 const api=readFileSync("api/index.ts","utf8");
 assert.match(api,/app\.post\("\/api\/internal\/billing\/process-cancellations", handlePendingCancellations\)/);
 assert.match(api,/app\.get\("\/api\/internal\/billing\/process-cancellations", handlePendingCancellations\)/);
 const handler=api.slice(api.indexOf("const handlePendingCancellations ="),api.indexOf('app.post("/api/internal/billing/process-cancellations"'));
 assert.match(handler,/if \(!cronSecret \|\| req\.headers\.authorization/);
 assert.match(handler,/await processPendingCancellations\(\)/);
 assert.match(handler,/return res\.status\(500\)/);
});
