import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

import {mainProjectServices,quickJobServices,recurringServices,customServiceQuotePath,formatCustomServicePrice} from "../src/lib/customServiceCatalogue";
test("all offers open the USD enquiry flow with unique service identifiers",()=>{
 const services=[...mainProjectServices,...quickJobServices,...recurringServices];
 assert.equal(new Set(services.map(s=>s.id)).size,20);
 for(const service of services){
  const url=new URL(customServiceQuotePath(service.id,"INTL")!,"https://example.org");
  assert.equal(url.pathname,"/book-demo");
  assert.equal(url.searchParams.get("service"),service.id);
  assert.equal(url.searchParams.get("market"),"INTL");
  assert.match(formatCustomServicePrice(service,"INTL"),/^From \$[\d,]+$/);
 }
 assert.doesNotMatch(read("scripts/public-route-html.ts"),/MYR|market=MY/);
 assert.ok(read("src/components/StudioSalesPages.tsx").includes("<PriceLinks/>"));
});
test("the private USD rate card includes the additional quick jobs, projects and recurring support",()=>{
 const card=read("docs/sales/custom-site-rate-card-usd.md");
 for(const offer of ["Landing page","Homepage redesign","Website content updates","Contact form setup","Mobile layout improvements","Analytics setup","Website enquiry dashboard","WordPress content migration","Business website","Premium WordPress website","Website with CMS and CRM","Custom business application","Website maintenance","Website management","CRM and analytics support"]) assert.ok(card.includes(offer),offer);
 assert.ok(card.includes("$150–$350"));
 assert.ok(card.includes("$79–$149"));
});
