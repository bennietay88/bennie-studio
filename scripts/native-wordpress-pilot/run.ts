import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {provisionApprovedWordPress} from "../../server/nativeWordPressProvisioning.ts";

assert.equal(process.env.CI,"true","Disposable CI only");
const local="http://127.0.0.1:8080";
const origin="https://wp-pilot.example.com";
const password=process.env.PILOT_APP_PASSWORD;
assert.ok(password);
const bytes=await readFile("/tmp/sitefoundry-pilot.zip");
const artifact={siteUrl:origin,themeSlug:"sitefoundry-pilot",sha256:createHash("sha256").update(bytes).digest("hex")};
const request=async(input:string,init:RequestInit={})=>{
 const u=new URL(input);
 assert.equal(u.origin,origin);
 const r=await fetch(local+u.pathname+u.search,{...init,redirect:"error"});
 // Test adapter runs ONLY on the disposable loopback container. WordPress
 // advertises its actual HTTP origin; simulate the public HTTPS canonical origin
 // after verifying it. Production transport never permits loopback.
 if(u.pathname.endsWith("/health")&&r.ok){
  const data=await r.json();
  assert.equal(new URL(data.siteUrl).origin,local);
  return new Response(JSON.stringify({...data,siteUrl:origin}),{status:r.status,headers:{"Content-Type":"application/json"}});
 }
 return r;
};
let stored:any=null;
const db={from(table:string){assert.equal(table,"native_wordpress_deployments");return {
 async insert(row:any){if(stored)return {error:{code:"23505"}};stored={...row};return {error:null}},
 update(payload:any){const q={eq(){return q},select(){return q},async maybeSingle(){if(stored?.status!=="running")return {data:null,error:null};stored={...stored,...payload};return {data:{proposal_id:"pilot"},error:null}}};return q}
};}};
const auth="Basic "+Buffer.from("pilotadmin:"+password).toString("base64");
const payload={projectId:"native-pilot",themeSlug:artifact.themeSlug,themeFilename:artifact.themeSlug+".zip",themeZipBase64:bytes.toString("base64")};
const noAuth=await fetch(local+"/wp-json/sitefoundry/v1/provision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
assert.ok([401,403].includes(noAuth.status));
const noBackup=await fetch(local+"/wp-json/sitefoundry/v1/provision",{method:"POST",headers:{Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify(payload)});
assert.equal(noBackup.status,409);
const result=await provisionApprovedWordPress({db,proposalId:"native-pilot",reviewAt:"fixture-review",artifact,assertApproved:async()=>{},request,encryptionKey:Buffer.alloc(32,4).toString("base64")},{confirm:true,isolated:true,username:"pilotadmin",applicationPassword:password,themeZipBase64:payload.themeZipBase64});
assert.equal(result.status,"verified");
assert.equal(stored.status,"verified");
assert.ok(stored.recovery_encrypted&&stored.recovery_sha256);
assert.match(await (await fetch(local+"/")).text(),/Bennie Studio pilot home/);
const health=await (await fetch(local+"/wp-json/sitefoundry/v1/health",{headers:{Authorization:auth}})).json();
assert.equal(health.projectId,"native-pilot");
assert.equal(health.activeTheme,"sitefoundry-pilot");
const other=await fetch(local+"/wp-json/sitefoundry/v1/backup",{method:"POST",headers:{Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify({projectId:"unrelated-project"})});
assert.equal(other.status,409);
console.log("Actual disposable WordPress connector: backup, install, seed, homepage, project ownership and rejection verified.");
