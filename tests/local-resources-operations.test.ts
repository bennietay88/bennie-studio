import test from "node:test";
import assert from "node:assert/strict";
import {normalizeResourcesOperations,readResourcesOperations,resourcesJson} from "../server/localResourcesHybrid.mjs";

test("Resources operations snapshot keeps only bounded, useful attribution evidence",()=>{
 const snapshot=normalizeResourcesOperations({
  attribution:{checkedAt:"2026-12-31T00:00:00.000Z",total:3,matched:1,unmatched:1,unattributed:1,coverage:33.3,records:[
   {clickId:"clk_12345678901234567890",status:"matched",program:"highlevel",page:"/decisions/highlevel-pricing-total-cost",clickedAt:"2026-12-30T08:00:00.000Z",source:"social",utmSource:"pinterest",utmMedium:"organic_social",campaign:"pod-launch",utmContent:"pin-01",utmTerm:"pod margin",referrerHost:"pinterest.com",ctaPosition:"article-inline",sessionId:"private-session",email:"private@example.com"},
   {clickId:"clk_unmatched",status:"unmatched",page:"https://attacker.invalid/steal"},
   {status:"unattributed",page:"/learn/guide"}
  ]},
  affiliatePortfolio:{ledgerCapped:false,rows:[
   {slug:"highlevel",name:"HighLevel",model:"subscription_recurring",path:"/decisions/highlevel-pricing-total-cost",publicTerms:"Public terms; contract must be checked.",source:"https://affiliate.gohighlevel.com/",linked:true,approvalEvidenced:false,recurringVerifiedTerms:false,contract:{confirmed:false,accountAccepted:false,evidence:"owner private evidence"},metrics:{approvedUsd:12,paidUsd:7,transactions:2},email:"private@example.com"}
  ]},
  editorial:{config:{enabled:false},articles:[
   {slug:"long-form-guide",title:"A complete practical guide to the topic",keyword:"topic",program:"highlevel",status:"approved",publishAt:"2027-01-02T09:00:00.000Z",revision:4,body:"PRIVATE BODY",sources:[{url:"https://private.invalid"}]},
   {slug:"published-guide",title:"A published guide",status:"published",publishedAt:"2026-12-28T10:00:00.000Z",publishAt:"2026-12-25T10:00:00.000Z"}
  ],runs:[{at:"2026-12-30T00:00:00.000Z",published:["published-guide"]}]},
  seo:{generatedAt:"2026-12-31T00:00:00.000Z",inventory:{published:20,valid:19,drafts:3,approved:1},geo:{directAnswerReady:12,sourceSupported:19},performance:{fresh:true,generatedAt:"2026-12-31T00:00:00.000Z",pages:[{page:"https://resources.bennietay.com/learn/guide",pageviews:120,affiliateClicks:4,revenue:8},{page:"https://attacker.invalid/"}]},search:{fresh:true,period:"2026-12",checkedAt:"2026-12-30T00:00:00.000Z",opportunities:[{query:"best POD printer",page:"/learn/pod-guide",impressions:120,clicks:4,position:8.2,ctr:3.33,action:"Improve the evidence"}]},issues:[{priority:"P0",path:"/learn/guide",code:"missing_source",detail:"Add trustworthy sources."}]},
  delivery:{smtpConfigured:true,counts:{pending:4,sent:3,failed:1,suppressed:2}},
  lifecycle:{delivery:{pending:2,sent:8},recovery:{pending:1,sent:0},needsReview:2,capped:false},
  products:{writeEnabled:false,status:"ready",count:5}
 },new Date("2026-12-31T12:00:00.000Z"));
 assert.equal(snapshot.attribution.matched,1);
 assert.equal(snapshot.attribution.records[0].program,"highlevel");
 assert.equal(snapshot.attribution.records[0].email,undefined);\n assert.equal(snapshot.attribution.records[0].source,"social");\n assert.equal(snapshot.attribution.records[0].utmSource,"pinterest");\n assert.equal(snapshot.attribution.records[0].campaign,"pod-launch");\n assert.equal(snapshot.attribution.records[0].sessionId,undefined);
 assert.equal(snapshot.attribution.records[1].page,"");
 assert.equal(snapshot.affiliatePortfolio.rows[0].contract.confirmed,false);
 assert.equal(snapshot.affiliatePortfolio.rows[0].contract.evidence,undefined);
 assert.equal(snapshot.editorial.articles[0].body,undefined);
 assert.equal(snapshot.editorial.articles[0].sources,undefined);
 assert.equal(snapshot.editorial.articleCounts.scheduled,1);
 assert.equal(snapshot.editorial.articleCounts.published,1);
 assert.equal(snapshot.seo.issues[0].priority,"P0");
 assert.equal(snapshot.seo.measuredPages.length,1);\n assert.equal(snapshot.seo.opportunities[0].query,"best POD printer");\n assert.equal(snapshot.seo.geo.sourceSupported,19);
 assert.equal(snapshot.delivery.counts.failed,1);
 assert.equal(snapshot.lifecycle.needsReview,2);
 assert.equal(snapshot.products.writeEnabled,false);
});

test("Resources operations reader uses only fixed, allowlisted read endpoints and degrades per panel",async()=>{
 const token="owner-session-token-for-local-snapshot-read";
 const calls=[];
 const fixtures={
  "/api/revenue-engine/attribution":{total:1,matched:1,unmatched:0,unattributed:0,coverage:100,records:[]},
  "/api/commercial-growth/affiliate-portfolio":{rows:[],ledgerCapped:false},
  "/api/organic-overview":{articles:[],config:{enabled:false},runs:[]},
  "/api/organic-seo-workbench":{inventory:{published:0,valid:0,drafts:0,approved:0},issues:[]},
  "/api/lead-delivery/status":{smtpConfigured:false,counts:{pending:0,sent:0,failed:0,suppressed:0}},
  "/api/commercial-growth/sales-lifecycle":{delivery:{pending:0,sent:0},recovery:{pending:0,sent:0},needsReview:0,capped:false}
 };
 const result=await readResourcesOperations(token,async(url,options)=>{
  const path=new URL(url).pathname;calls.push({path,method:options.method,redirect:options.redirect,cache:options.cache});
  if(path==="/api/admin/product-imports/namednest")return new Response("unavailable",{status:503,headers:{"content-type":"text/plain"}});
  return new Response(JSON.stringify(fixtures[path]),{status:200,headers:{"content-type":"application/json"}});
 });
 assert.equal(calls.length,7);
 assert.ok(calls.every(x=>x.method==="GET"&&x.redirect==="error"&&x.cache==="no-store"));
 assert.equal(result.attribution.available,true);
 assert.equal(result.editorial.available,true);
 assert.equal(result.products.available,false);
});

test("Resources snapshot reader rejects destinations outside the fixed hosted API allowlist",async()=>{
 const token="owner-session-token-for-local-snapshot-read";
 await assert.rejects(()=>resourcesJson(token,"https://example.com/api/admin/product-imports/namednest",async()=>new Response("{}")));
 await assert.rejects(()=>resourcesJson(token,"/api/admin/users",async()=>new Response("{}")));
});
