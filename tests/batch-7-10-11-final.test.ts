import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {publicStatus} from "../server/customerAiRequestQueue.ts";
test("expired result is never returned even when recovery cron is delayed",()=>{
 const row={id:"a",request_id:"r",status:"completed",result:{output:"private"},completed_at:new Date(Date.now()-86_400_001).toISOString()};
 const result=publicStatus(row);assert.equal(result.status,"expired");assert.equal(result.result,null);
});
test("global error fallback and public navigation have no eager motion or base UI button",()=>{
 const root=readFileSync("src/components/ErrorBoundary.tsx","utf8");
 assert.doesNotMatch(root,/from "motion\/react"|from "\.\/ui\/button"/);
 assert.doesNotMatch(readFileSync("src/components/PublicSiteChrome.tsx","utf8"),/from "\.\/ui\/button"/);
 assert.match(root,/role="alert"/);
});
