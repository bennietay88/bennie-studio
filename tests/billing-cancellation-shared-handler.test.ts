import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("both cancellation methods share one guarded implementation",()=>{
 const api=readFileSync("api/index.ts","utf8");
 const routes=readFileSync("server/pendingCancellationRoutes.ts","utf8");
 assert.match(api,/createPendingCancellationsProcessor\(\{[\s\S]*?\}\)/);
 assert.match(api,/registerPendingCancellationRoutes\(\{ app, supabaseAdmin, processPendingCancellations \}\)/);
 assert.match(routes,/app\.post\("\/api\/internal\/billing\/process-cancellations", handlePendingCancellations\)/);
 assert.match(routes,/app\.get\("\/api\/internal\/billing\/process-cancellations", handlePendingCancellations\)/);
 const handler=routes.slice(routes.indexOf("const handlePendingCancellations ="),routes.indexOf('app.post("/api/internal/billing/process-cancellations"'));
 assert.match(routes,/const isAuthorized = \(req: Request\) => \{[\s\S]*?cronSecret && req\.headers\.authorization === `Bearer \$\{cronSecret\}`/);
 assert.match(handler,/if \(!isAuthorized\(req\)\)/);
 assert.match(handler,/await processPendingCancellations\(\)/);
 assert.match(handler,/return res\.status\(500\)/);
});
