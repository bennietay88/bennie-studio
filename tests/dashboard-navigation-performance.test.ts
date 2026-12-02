import assert from "node:assert/strict";
import test from "node:test";
import { createScopedInFlight } from "../src/lib/scopedInFlight.ts";
import { canPreloadCustomerRoute } from "../src/lib/customerRoutePreload.ts";
test("feature reads coalesce only in the same authenticated scope and are not cached after settlement", async () => {
 let calls=0;
 const load=createScopedInFlight(async (scope:string)=>{calls++; return scope;});
 const one=load("user-a:business-a"), duplicate=load("user-a:business-a"), other=load("user-b:business-a");
 assert.equal(one,duplicate); assert.notEqual(one,other);
 assert.deepEqual(await Promise.all([one,duplicate,other]),["user-a:business-a","user-a:business-a","user-b:business-a"]);
 assert.equal(calls,2);
 await load("user-a:business-a"); assert.equal(calls,3);
});
test("failed entitlement requests release the pending slot", async () => {
 let calls=0; const load=createScopedInFlight(async (_scope:string)=>{if(++calls===1)throw Error("temporary"); return true;});
 await assert.rejects(load("scope"),/temporary/); assert.equal(await load("scope"),true);
});
test("route intent respects network constraints",()=>{
 assert.equal(canPreloadCustomerRoute({saveData:true}),false);
 for (const effectiveType of ["slow-2g","2g","3g"]) assert.equal(canPreloadCustomerRoute({effectiveType}),false);
 assert.equal(canPreloadCustomerRoute({effectiveType:"4g"}),true);
});
