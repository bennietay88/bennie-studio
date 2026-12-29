import {defaults} from "../src/lib/serviceRates";
import {test} from "node:test";
import assert from "node:assert/strict";
import {project,rank,mergeProjects,exportProjects,csvProjects,selectDiscoveryWindow} from "../src/lib/localProjectDiscovery";
import {wordpressListings} from "../server/localProjectFeed";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary";

const lead=project({url:"https://example.org/jobs/12?utm_source=alert",title:"Looking for a renovation website",posted:"2026-12-30T00:00:00Z",fit:"Confirmed",access:"Free",brief:"Ongoing maintenance",budget:"$2000",competition:"4"})!;
const now=Date.parse("2026-12-30T02:00:00Z");
test("local qualification and safety exclusions",()=>{
 const r=rank(lead,now);
 assert.equal(r.offer,"Managed");assert.ok(r.priority);
 assert.equal(rank({...lead,access:"Unknown"},now).priority,false);
 assert.equal(rank({...lead,fit:"Mismatch"},now).score,0);
 assert.equal(rank({...lead,deadline:"2026-12-29"},now).expired,true);
 assert.equal(rank({...lead,title:"Landing page",brief:"Website"},now).offer,"Individual");
 assert.equal(rank({...lead,brief:"CRM"},now).offer,"Custom");
 assert.equal(rank(lead,now+8*86400000).priority,false);
});
test("deduplicate and export without losing drafts or evaluating formulas",()=>{
 assert.equal(project({url:"javascript:alert(1)"}),null);
 const rows=mergeProjects([],[{...lead,buyer:"=1+1",draft:'A "quote",\nnext line'},lead]);
 assert.equal(rows.length,1);
 const [copy]=csvProjects(exportProjects(rows));
 assert.equal(copy.draft,rows[0].draft);assert.equal(copy.buyer,"'=1+1");
});
test("project source is read-only and limited to local listing links",()=>{
 assert.ok(localWorkspaceApiAllowed("GET","/api/local-workspace/project-feed"));
 assert.ok(!localWorkspaceApiAllowed("POST","/api/local-workspace/project-feed"));
 const result=wordpressListings('<a href="/job/wordpress-design/">WordPress design · Posted December 30, 2026</a><a href="https://elsewhere.example/job/x/">x</a>');
 assert.equal(result.length,1);assert.equal(result[0].posted,"December 30, 2026");
});

test("discovery prefers the last 24 hours and falls back to seven days only when empty",()=>{
 const now=Date.parse("2026-12-30T12:00:00Z");
 const rows=[{posted:"2026-12-30T08:00:00Z"},{posted:"2026-12-27T08:00:00Z"}];
 const latest=selectDiscoveryWindow(rows,now);
 assert.equal(latest.window,"24h");assert.equal(latest.items.length,1);
 const fallback=selectDiscoveryWindow(rows.slice(1),now);
 assert.equal(fallback.window,"7d");assert.equal(fallback.items.length,1);
 assert.equal(selectDiscoveryWindow([{posted:"2026-12-20T08:00:00Z"}],now).window,"empty");
});
test("score breakdown keeps budget and profitability inside the 15-point commercial category",()=>{
 const r=rank(lead,now);
 assert.equal(r.points.budget+r.points.profitability,15);
 assert.equal(Object.values(r.points).reduce((a,b)=>a+b,0),100);
 assert.ok(r.eligibility.includes("Eligible"));
});

test("small fixes use the published rate and a thirty-minute cap",()=>{
 const fix={...lead,title:"Small website fix",brief:"Change a label"};
 assert.equal(rank(fix,now).price,"From $59 USD");
 assert.equal(rank(fix,now).hours,"0.5");
 const book=structuredClone(defaults);
 book["small-fix"].usd=65;
 assert.equal(rank(fix,now,book).price,"From $65 USD");
});
