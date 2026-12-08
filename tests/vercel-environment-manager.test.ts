import test from "node:test";
import assert from "node:assert/strict";
import { safeManifest,compareManifests,prepareImport,selectReplaceableVariable } from "../server/vercelEnvironmentRoutes.js";
test("inventory strips provider values, IDs and arbitrary response data",()=>{
  const result=safeManifest({envs:[{key:"API_KEY",type:"sensitive",target:["production"],value:"fake-not-for-export",id:"internal"}],hiddenProductionEnvCount:1});
  assert.deepEqual(result,{rows:[{key:"API_KEY",type:"sensitive",targets:["production"],branchSpecific:false,customEnvironment:false}],hiddenProductionEnvCount:1});
  assert.equal(JSON.stringify(result).includes("fake-not-for-export"),false);
});
test("migration plan treats protected secrets as replacement-required and existing names as present only",()=>{
  const source=safeManifest({envs:[{key:"API_KEY",type:"sensitive",target:["production"]},{key:"FLAG",type:"encrypted",target:["preview"]},{key:"VERCEL_TEAM_ID",type:"encrypted",target:["production"]}]}).rows;
  const dest=safeManifest({envs:[{key:"FLAG",type:"encrypted",target:["preview"]}]}).rows;
  assert.deepEqual(compareManifests(source,dest).map(r=>r.status),["replacement-required","already-present","manual-review"]);
});
test("bulk import rejects existing scoped variables, blanks and platform identifiers",()=>{
  const existing=safeManifest({envs:[{key:"API_KEY",type:"sensitive",target:["production"]}]}).rows;
  assert.throws(()=>prepareImport("API_KEY=fake","production",existing,true),/already exists/);
  assert.throws(()=>prepareImport("KEY=","production",[],true),/Blank/);
  assert.throws(()=>prepareImport("VERCEL_PROJECT_ID=fake","production",[],true),/reserved/);
  assert.throws(()=>prepareImport("KEY=fake","development",[],true),/production and preview/);
  assert.deepEqual(prepareImport("FLAG=true","preview",[],false),[{key:"FLAG",value:"true",type:"encrypted",target:["preview"]}]);
});

test("replacement requires the exact destination entry and all its targets",()=>{
  const payload={envs:[{id:"env_abc",key:"API_KEY",type:"sensitive",target:["production","preview"]}]};
  assert.equal(selectReplaceableVariable(payload,"API_KEY",["preview","production"]),"env_abc");
  assert.throws(()=>selectReplaceableVariable(payload,"API_KEY",["production"]),/missing or ambiguous/);
  assert.throws(()=>selectReplaceableVariable({...payload,hiddenProductionEnvCount:1},"API_KEY",["production","preview"]),/Incomplete/);
  assert.throws(()=>selectReplaceableVariable({envs:[{...payload.envs[0],gitBranch:"test"}]},"API_KEY",["production","preview"]),/special scope/);
});
