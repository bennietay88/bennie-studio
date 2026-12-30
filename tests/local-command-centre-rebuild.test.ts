import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read=(path:string)=>readFileSync(path,"utf8");

test("Command Centre provides real Marketing OS and Business OS routes",()=>{
 const app=read("src/localOutreachMain.tsx");
 const launchpad=read("src/components/SuperAdmin/LocalOsLaunchpad.tsx");
 assert.ok(app.includes('<Route path="/admin/marketing_os" element={<LocalMarketingOS/>}/>'));
 assert.ok(app.includes('<Route path="/admin/business_os" element={<LocalBusinessOS/>}/>'));
 assert.ok(!app.includes('<Route path="/admin/marketing_os" element={<Navigate'));
 assert.ok(!app.includes('<Route path="/admin/business_os" element={<Navigate'));
 for(const area of ["Portfolio","Operating systems","Bennie Studio","Bennie Resources"])assert.ok(app.includes('label:"'+area+'"'));
 for(const path of ["/admin/studio/project-discovery","/admin/studio/prospects","/admin/studio/customers","/admin/resources?tab=acquisition","/admin/resources?tab=finance"])assert.ok(launchpad.includes(path));
});

test("Resources research controls use the local scoped API and disclose shared monitor scope",()=>{
 const acquisition=read("src/components/SuperAdmin/LocalResourcesAcquisition.tsx");
 const workspace=read("src/components/SuperAdmin/LocalResourcesWorkspace.tsx");
 assert.ok(acquisition.includes('/api/local-workspace/revenue-os?business=resources'));
 assert.ok(acquisition.includes('/api/local-workspace/revenue-os/discover'));
 assert.ok(acquisition.includes('/api/local-workspace/revenue-os/monitor'));
 assert.ok(acquisition.includes('stream:"Bennie Resources"'));
 assert.ok(acquisition.includes("owner-wide"));
 assert.ok(workspace.includes('id:"acquisition",label:"Demand research"'));
 assert.ok(workspace.includes('<LocalResourcesAcquisition/>'));
});
