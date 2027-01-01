import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {WORK_SAMPLES} from "../src/lib/unifiedPortfolioStudies";
import {publicRouteKind} from "../src/lib/publicRouteLoading";
import {publicDocumentSummary} from "../scripts/public-route-html";
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("portfolio imports twenty unique independent studies",()=>{
 assert.equal(WORK_SAMPLES.length,20);
 assert.equal(new Set(WORK_SAMPLES.map(x=>x.id)).size,20);
 for(const s of WORK_SAMPLES){assert.match(s.id,/^[a-z0-9-]+$/);assert.ok(s.title&&s.description&&s.challenge&&s.approach&&s.proofPlan);assert.match(s.href,/^\/(portfolio\/studies|commercial-demos)\//);}
});
test("native portfolio and custom website routes have explicit public loading and HTML contracts",()=>{
 const config=JSON.parse(read("vercel.json"));const app=read("src/App.tsx");const chrome=read("src/components/PublicSiteChrome.tsx");
 for(const p of ["/portfolio","/custom-websites",...WORK_SAMPLES.map(s=>"/portfolio/studies/"+s.id)]){
  assert.equal(publicRouteKind(p),"unified");
  assert.ok(config.routes.some((r:{src?:string;dest?:string})=>r.src&&r.dest?.endsWith("/index.html")&&new RegExp(r.src).test(p)));
 }
 for(const p of ["/portfolio","/custom-websites","/portfolio/studies/:slug","/portfolio/project/:id"])assert.ok(app.includes('path="'+p+'"'));
 assert.ok(chrome.includes('href: "/portfolio"')&&chrome.includes('href: "/custom-websites"'));
 const template='<html><head><title>Studio</title></head><body><div id="root"></div></body></html>';
 const catalogue=publicDocumentSummary(template,"/portfolio");
 for(const s of WORK_SAMPLES)assert.ok(catalogue.includes('/portfolio/studies/'+s.id));
 assert.match(catalogue,/Good websites/);
 assert.match(catalogue,/Four distinct points of view/);
 assert.match(catalogue,/More ways to make an impression/);
 assert.match(catalogue,/Independent design studies, not commissioned client projects/);
 assert.doesNotMatch(catalogue,/Explore our website work/);
 assert.equal((catalogue.match(/href="\\/portfolio\\/studies\\//g)||[]).length,20);
 const featuredPositions=["kinfolk-property-group","form-and-field-architecture","solace-physiotherapy","arcana-creative-agency"].map(id=>catalogue.indexOf('/portfolio/studies/'+id));
 assert.ok(featuredPositions.every((position,index)=>position>=0&&(index===0||position>featuredPositions[index-1])));
});
test("custom project enquiries enter the native quote path and published portfolio uses approved API",()=>{
 const code=read("src/components/UnifiedCommercialPages.tsx");
 const studyCase=read("src/components/PortfolioStudyCase.tsx");
 assert.match(code,/PortfolioStudyCase/);
 assert.match(studyCase,/Independent design concept, not a commissioned client project/);
 assert.match(code,/\/book-demo\?product=custom-wordpress/);
 assert.doesNotMatch(code,/https:\/\/web\.bennietay\.com/);
 assert.match(code,/\/api\/public\/portfolio-cms\/portfolio/);
 assert.doesNotMatch(code,/service_role|STRIPE_SECRET_KEY|dangerouslySetInnerHTML/);
});

import {portfolioArtwork} from "../scripts/unified-portfolio-artwork";
import {ACTIVE_DEMO_IDS,DEMO_PAGES} from "../src/portfolio-native/data/flagshipSelection";
test("all original covers and demo photos are valid local WebP assets",()=>{const assets=portfolioArtwork();assert.equal(assets.size,31);for(const s of WORK_SAMPLES)assert.ok(assets.has("/portfolio-artwork/covers/"+s.id+"-cover.webp"));for(const id of ACTIVE_DEMO_IDS){assert.ok(DEMO_PAGES[id].length>=3);assert.equal(publicRouteKind("/portfolio/demo/"+id),"portfolio-demo");}});
