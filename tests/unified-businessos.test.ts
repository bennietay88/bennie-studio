import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Business OS uses Studio auth, retains source owner scope and does not expose credentials",()=>{
 const routes=read("server/businessos/routes.ts"),app=read("src/App.tsx"),client=read("src/businessos/client.tsx");
 assert.match(app,/path="\/businessos\/\*" element=\{<BusinessOSRoute/);
 assert.match(read("src/components/PrivateDashboardRoutes.tsx"),/export function BusinessOSRoute\(\)\{return <ProtectedRoute allowedRoles=\{\["super_admin"\]\}/);
 assert.match(routes,/app\.get\(route,authenticate,superAdminOnly/);
 assert.match(routes,/app\.post\(route,authenticate,superAdminOnly/);
 assert.match(routes,/p_owner:owner/);
 assert.match(routes,/studio_businessos_action/);
 assert.match(routes,/studio_businessos_read/);
 assert.match(routes,/workerAuthorized\(requestFrom\(req\)\)/);
 assert.doesNotMatch(routes,/SITEFOUNDRY_DATABASE_URL|from "\.\/db"/);
 assert.match(client,/getSession\(\)/);
 assert.doesNotMatch(client,/SITEFOUNDRY_DATABASE_URL|BUSINESSOS_WORKER_TOKEN/);
 for(const p of ["home","analytics","growth","operations","daily","execution"])assert.doesNotMatch(read("src/businessos/"+p+".tsx"),/next\/link/);
});
