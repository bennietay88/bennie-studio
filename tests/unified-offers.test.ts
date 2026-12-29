import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("custom website page keeps the original offer layout and defaults enquiry links to USD",()=>{
 const pages=read("src/components/UnifiedCommercialPages.tsx");
 const start=pages.indexOf("export function CustomWebsiteServices(){");
 const end=pages.indexOf("\nexport function EcommerceServices(){",start);
 const page=pages.slice(start,end);
 assert.ok(page.includes("Choose a starting project direction"));
 assert.ok(page.includes("What we can scope"));
 assert.ok(page.includes("What may be quoted separately"));
 assert.ok(page.includes("customQuoteUsd(p.id)"));
 assert.ok(!page.includes("customQuote("));
 assert.ok(pages.includes("market=INTL&source=custom-websites"));
 assert.ok(page.includes("usdProjectPrices[p.id]"));
 assert.ok(!page.includes("customServiceGroups"));
 assert.ok(!page.includes("Malaysia · MYR"));
 assert.ok(!page.includes("International · USD"));
 assert.ok(!page.includes("aria-label=\"Choose pricing currency\""));
});

test("the private USD rate card includes the additional quick jobs, projects and recurring support",()=>{
 const card=read("docs/sales/custom-site-rate-card-usd.md");
 for(const offer of ["Landing page","Homepage redesign","Website content updates","Contact form setup","Mobile layout improvements","Analytics setup","Website enquiry dashboard","WordPress content migration","Business website","Premium WordPress website","Website with CMS and CRM","Custom business application","Website maintenance","Website management","CRM and analytics support"]) assert.ok(card.includes(offer),offer);
 assert.ok(card.includes("$150–$350"));
 assert.ok(card.includes("$79–$149"));
});
