import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync,readFileSync } from "node:fs";
import { join } from "node:path";

function files(dir:string):string[]{
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(dir,entry.name)):/\.(?:ts|tsx|js|mjs)$/.test(entry.name)?[join(dir,entry.name)]:[]);
}
test("server consumers use the central AI resolver rather than direct provider environment access",()=>{
  const direct=/process\s*\.\s*env\s*(?:\.\s*(?:OPENAI_API_KEY|DEEPSEEK_API_KEY)\b|\[\s*["'](?:OPENAI_API_KEY|DEEPSEEK_API_KEY)["']\s*\])/;
  const offenders=[...files("api"),...files("server"),...files("src/lib")].filter(path=>direct.test(readFileSync(path,"utf8")));
  assert.deepEqual(offenders,[]);
});
test("all four known live AI consumers are explicitly wired to runtime configuration",()=>{
  for(const path of ["api/index.ts","server/publicFunnelRoutes.ts","server/customerAiGenerationRoutes.ts","server/internalAiDraftRoutes.ts"]){
    assert.match(readFileSync(path,"utf8"),/await resolveAiSecret\(|Promise\.all\(\[resolveAiSecret\(/,path);
  }
});
