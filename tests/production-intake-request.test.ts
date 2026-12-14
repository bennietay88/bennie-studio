import test from "node:test";
import assert from "node:assert/strict";
import {productionIntakeRequest} from "../src/lib/productionIntakeRequest";
test("intake drafts omit populated fields and flag missing source review",()=>{
 const r=productionIntakeRequest({brand:"Cedar",sourceUrl:"https://example.org",email:"private@example.org"},"growth");
 assert.ok(!r.missing.some(x=>x.includes("trading name")||x.includes("contact email")));
 assert.ok(r.missing.some(x=>x.includes("existing-site")));
 assert.equal(r.commerce.length,0);assert.doesNotMatch(r.document,/Cedar|private@example/);
});
test("online store intake explicitly separates commerce acceptance from theme generation",()=>{
 const r=productionIntakeRequest({},"online-store");
 assert.ok(r.commerce.some(x=>x.includes("sandbox checkout")));
 assert.ok(r.commerce.some(x=>x.includes("shipping")));
 assert.match(r.document,/Do not include credentials/);
});
