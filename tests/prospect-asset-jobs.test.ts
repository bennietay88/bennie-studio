import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import ts from "typescript";
import test from "node:test";
import assert from "node:assert/strict";
import { buildCreditFreeProspectConcept, generateProspectDesign } from "../server/prospectAssetJobs.ts";
test("retired scheduled jobs cannot generate a design without an operator instruction",async()=>{
 const result=await generateProspectDesign({} as any,{payload:{prospectId:"p",salesMessageId:"m"}} as any,"https://app.bennietay.com",async()=>{throw Error("unexpected fetch")});
 assert.equal(result.skipped,"preview_instruction_required");
});
test("a generic concept uses company and industry without a source website",()=>{
 const site=buildCreditFreeProspectConcept({name:"North Lane Plumbing",industry:"Plumbing"},{services:["Plumbing"]});
 assert.match(JSON.stringify(site.pages),/North Lane Plumbing/);
 assert.match(JSON.stringify(site.pages),/Plumbing/);
 assert.equal(site.theme.sourceDriven,false);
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
