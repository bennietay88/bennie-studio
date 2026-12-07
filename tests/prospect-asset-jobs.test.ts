import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import ts from "typescript";
import test from "node:test";
import assert from "node:assert/strict";
import { prospectAssetWindow, selectProspectAssetCandidates } from "../server/prospectAssetJobs.ts";
test("prepare reviews early and design only close to the planned send",()=>{
 const now=Date.parse("2026-12-07T01:00:00Z");
 assert.equal(prospectAssetWindow(1,"2026-12-09T01:00:00Z",now),true);
 assert.equal(prospectAssetWindow(2,"2026-12-12T01:00:00Z",now),false);
 assert.equal(prospectAssetWindow(2,"2026-12-08T01:00:00Z",now),true);
 assert.equal(prospectAssetWindow(3,"2026-12-08T01:00:00Z",now),false);
 const base={prospect_id:"p",scheduled_at:"2026-12-08T01:00:00Z",provider_payload:{outreachPolicy:"review_first_v2",directStage:1}};
 assert.equal(selectProspectAssetCandidates([{...base,status:"draft"},{...base,status:"suppressed"},{...base,status:"cancelled"}],now).length,1);
});

test("server-side preview blueprint runtime dependencies use explicit Node ESM specifiers",()=>{
 const visited=new Set<string>();
 function inspect(path:string){
  if(visited.has(path))return;
  visited.add(path);
  const source=readFileSync(path,"utf8");
  const ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
  for(const statement of ast.statements){
   if(!ts.isImportDeclaration(statement)&&!ts.isExportDeclaration(statement))continue;
   if(ts.isImportDeclaration(statement)&&statement.importClause?.isTypeOnly)continue;
   if(ts.isExportDeclaration(statement)&&statement.isTypeOnly)continue;
   const module=statement.moduleSpecifier;
   if(!module||!ts.isStringLiteral(module)||!module.text.startsWith("."))continue;
   assert.match(module.text,/\.js$/,path+" runtime import "+module.text+" must resolve in native Node ESM");
   const target=resolve(dirname(path),module.text.replace(/\.js$/,".ts"));
   assert.ok(existsSync(target),"missing source for "+module.text+" in "+path);
   inspect(target);
  }
 }
 inspect(resolve("src/constants/pageBlueprints.ts"));
 inspect(resolve("src/lib/designQa.ts"));
 assert.ok(visited.size>=7);
});
