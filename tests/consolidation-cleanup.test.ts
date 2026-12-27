import assert from "node:assert/strict";
import {test} from "node:test";
import {existsSync,readFileSync,readdirSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("one canonical portfolio site schema serves CMS and native demos",()=>{
 assert.equal(existsSync(new URL("../src/portfolio-native/shared/portfolioSite.ts",import.meta.url)),false);
 assert.match(read("src/portfolio-native/hooks/portfolioSiteContext.ts"),/from "\.\.\/\.\.\/lib\/portfolioSite"/);
 assert.match(read("src/lib/portfolioSite.ts"),/export const siteSchema/);
});
test("retired direct Neon adapters and standalone Growth OS sidebar do not return",()=>{
 const dir=new URL("../server/businessos/",import.meta.url);
 assert.deepEqual(readdirSync(dir).filter(f=>f.endsWith(".ts")).sort(),["access.ts","competitorMonitor.ts","routes.ts","schemas.ts","whatsappWebhook.ts"]);
 assert.equal("postgres" in JSON.parse(read("package.json")).dependencies,false);
 assert.doesNotMatch(read("src/businessos/businessos.css"),/\.bos-(?:sidebar(?:-bottom)?|brand|mark|policy|menu|mobile-close|backdrop|nav-label|nav-link|active|open)\b/);
 assert.match(read("src/components/PrivateDashboardRoutes.tsx"),/<DashboardLayout[^>]*><BusinessOSRoutes/);
});
