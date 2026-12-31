import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
test("portable launcher parses and opens only the reported loopback address",()=>{
 const r=spawnSync(process.execPath,["--check","scripts/portable-outreach.mjs"],{encoding:"utf8"});
 assert.equal(r.status,0,r.stderr);
 const source=readFileSync("scripts/portable-outreach.mjs","utf8");
 assert.match(source,/writeFileSync\(configPath,template,\{flag:"wx",mode:0o600\}\)/);
 assert.match(source,/homedir\(\)/);
 assert.match(source,/npm ci --include=dev/);
 assert.match(source,/platform\+":"\+process\.arch\+":"\+version/);
 assert.match(source,/safe\.includes\("Bennie Studio & Resources Local Workspace: http:\/\/127\.0\.0\.1:"\+port\)/);
 assert.match(source,/const dependencyEnv=\{\.\.\.safeEnvironment\(\),NODE_ENV:"development"\}/);
 assert.match(source,/"SUPABASE_SERVICE_ROLE_KEY="/);
 assert.match(source,/"RESEND_API_KEY="/);
});
test("portable folder has Mac, Windows and Linux entry points",()=>{
 for(const suffix of ["command","cmd","sh"])assert.match(readFileSync("Start Bennie Outreach."+suffix,"utf8"),/portable-outreach\.mjs/);
});
