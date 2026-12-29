import {defaults} from "../src/lib/serviceRates";
import {test} from "node:test";
import assert from "node:assert/strict";
import {project,rank,mergeProjects,exportProjects,csvProjects,selectDiscoveryWindow,detectCountry,parseAlertEmail,restoreLegacyScheduleHours} from "../src/lib/localProjectDiscovery";
import {readLocalProjectStore,saveLocalProjectStore} from "../server/localProjectStore";
import {startLocalProjectDiscoveryScheduler} from "../server/localProjectScheduler";
import {mkdtemp,readFile,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {wordpressListings,checkJobicyStatuses} from "../server/localProjectFeed";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary";

const lead=project({url:"https://example.org/jobs/12?utm_source=alert",title:"Request for proposal: website maintenance for renovation contractor",posted:"2026-12-30T00:00:00Z",fit:"Confirmed",access:"Free",listingStatus:"Active",statusOverride:"true",location:"Kuala Lumpur, Malaysia",brief:"Ongoing website maintenance",budget:"$2000",competition:"4"})!;
const now=Date.parse("2026-12-30T02:00:00Z");
test("local qualification and safety exclusions",()=>{
 const r=rank(lead,now);
 assert.equal(r.offer,"Recurring");assert.ok(r.priority);
 assert.equal(rank({...lead,access:"Unknown"},now).priority,false);
 assert.equal(rank({...lead,fit:"Mismatch"},now).score,0);
 assert.equal(rank({...lead,eligibility:"Ineligible"},now).score,0);
 assert.equal(rank({...lead,listingStatus:"Closed"},now).expired,true);
 assert.equal(rank({...lead,listingStatus:"Unknown"},now).score,0);
 assert.equal(rank({...lead,source:"Jobicy",listingStatus:"Unverified"},now).score,0);
 assert.equal(rank({...lead,listingStatus:"Active"},now).priority,true);
 assert.equal(rank({...lead,deadline:"2026-12-29"},now).expired,true);
 assert.equal(rank({...lead,title:"Landing page",brief:"Website"},now).offer,"Individual");
 assert.equal(rank({...lead,title:"CRM dashboard build",brief:"CRM"},now).offer,"Custom");
 assert.equal(rank(lead,now+8*86400000).priority,false);
});
test("deduplicate and export without losing drafts or evaluating formulas",()=>{
 assert.equal(project({url:"javascript:alert(1)"}),null);
 const rows=mergeProjects([],[{...lead,buyer:"=1+1",draft:'A "quote",\nnext line'},lead]);
 assert.equal(rows.length,1);
 const [copy]=csvProjects(exportProjects(rows));
 assert.equal(copy.draft,rows[0].draft);assert.equal(copy.buyer,"'=1+1");
});
test("PR178 browser records merge into the local store and retain the prior schedule",()=>{
 const legacy={url:"https://example.org/jobs/13",title:"Old browser-saved website project",stage:"Applied",follow:"2026-12-31",draft:"Existing proposal draft"};
 const rows=mergeProjects([lead],[legacy,lead]);
 assert.equal(rows.length,2);
 const migrated=rows.find(row=>row.url===legacy.url);
 assert.equal(migrated?.stage,"Applied");assert.equal(migrated?.follow,"2026-12-31");assert.equal(migrated?.draft,"Existing proposal draft");
 assert.equal(restoreLegacyScheduleHours(0,3),3);
 assert.equal(restoreLegacyScheduleHours(6,3),6);
 assert.equal(restoreLegacyScheduleHours(0,0),0);
 assert.equal(restoreLegacyScheduleHours(0,99),0);
});
test("project source is read-only and limited to local listing links",()=>{
 assert.ok(localWorkspaceApiAllowed("GET","/api/local-workspace/project-feed"));
 assert.ok(localWorkspaceApiAllowed("GET","/api/local-workspace/projects"));
 assert.ok(localWorkspaceApiAllowed("POST","/api/local-workspace/projects"));
 assert.ok(localWorkspaceApiAllowed("POST","/api/local-workspace/project-discover"));
 assert.ok(!localWorkspaceApiAllowed("POST","/api/local-workspace/project-feed"));
 const result=wordpressListings('<rss><channel><item><title>WordPress design</title><link>https://jobs.wordpress.net/job/wordpress-design/</link><pubDate>December 30, 2026</pubDate><description>Location: Kuala Lumpur, Malaysia</description></item><item><title>Other job</title><link>https://elsewhere.example/job/x/</link></item></channel></rss>');
 assert.equal(result.length,1);assert.equal(result[0].posted,"December 30, 2026");assert.equal(result[0].country,"MY");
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
 assert.ok(r.eligibility.toLowerCase().includes("eligible"));
});

test("small fixes use the published rate and a thirty-minute cap",()=>{
 const fix={...lead,title:"Small website fix",brief:"Change a label"};
 assert.equal(rank(fix,now).price,"From $59 USD");
 assert.equal(rank(fix,now).hours,"0.5");
 const book=structuredClone(defaults);
 book["small-fix"].usd=65;
 assert.equal(rank(fix,now,book).price,"From $65 USD");
});

test("country detection and pasted job-alert parsing retain the original URL",()=>{
 assert.equal(detectCountry("Sydney, Australia"),"AU");
 assert.equal(detectCountry("Singapore"),"SG");
 assert.equal(detectCountry("Remote · US"),"US");
 assert.equal(detectCountry("Malaysia and Australia"),"Unknown");
 const parsed=parseAlertEmail("From: Alerts\nSubject: Looking for a WordPress redesign\nBuyer: Example Ltd\nLocation: Toronto, Canada\nBudget: USD 1200\nPosted: 2026-12-30T01:00:00Z\nhttps://jobs.example.test/listing/42");
 assert.equal(parsed.url,"https://jobs.example.test/listing/42");
 assert.equal(parsed.buyer,"Example Ltd");
 assert.equal(parsed.country,"CA");
 assert.equal(parsed.budget,"USD 1200");
});
test("local project file store persists per owner with restrictive permissions",async()=>{
 const previous=process.env.HOME,home=await mkdtemp(join(tmpdir(),"bennie-project-store-"));
 process.env.HOME=home;
 const owner="a0000000-0000-4000-8000-000000000001";
 try{
  const saved=await saveLocalProjectStore(owner,{projects:[lead],scheduleHours:3,targetCountries:["MY"]});
  assert.equal(saved.projects.length,1);
  assert.equal(saved.scheduleHours,3);
  assert.deepEqual(saved.targetCountries,["MY"]);
  const restored=await readLocalProjectStore(owner);
  assert.equal(restored.projects[0].url,lead.url);
  const file=join(home,".config","bennie-studio","project-discovery",owner+".json");
  const mode=(await stat(file)).mode&0o777;
  assert.equal(mode,0o600);
  const other=await readLocalProjectStore("a0000000-0000-4000-8000-000000000002");
  assert.equal(other.projects.length,0);
  const contents=await readFile(file,"utf8");
  assert.ok(contents.includes("Request for proposal"));
 }finally{
  if(previous===undefined)delete process.env.HOME;else process.env.HOME=previous;
  await rm(home,{recursive:true,force:true});
 }
});
test("local scheduler persists only target-country listings without cloud storage",async()=>{
 const previous=process.env.HOME,home=await mkdtemp(join(tmpdir(),"bennie-project-schedule-"));
 process.env.HOME=home;
 const owner="b0000000-0000-4000-8000-000000000001";
 const now=Date.parse("2026-12-30T04:00:00Z");
 try{
  await saveLocalProjectStore(owner,{projects:[],scheduleHours:1,targetCountries:["MY"]});
  const worker=startLocalProjectDiscoveryScheduler({intervalMs:3600000,now:()=>now,discover:async()=>({items:[
   {url:"https://source.example/my",title:"Website redesign project",posted:new Date(now-3600000).toISOString(),location:"Kuala Lumpur, Malaysia",source:"Test feed"},
   {url:"https://source.example/us",title:"Website redesign project",posted:new Date(now-3600000).toISOString(),location:"New York, USA",source:"Test feed"},
   {url:"https://source.example/unknown",title:"Website redesign project",posted:new Date(now-3600000).toISOString(),source:"Test feed"}
  ],unavailable:["Jobicy"],notices:[]})});
  await worker.runNow();worker.stop();
  const restored=await readLocalProjectStore(owner);
  assert.equal(restored.projects.length,2);
  assert.ok(restored.projects.some(p=>p.country==="MY"));
  assert.ok(restored.projects.some(p=>p.country==="Unknown"));
  assert.deepEqual(restored.unavailableSources,["Jobicy"]);
  assert.equal(restored.lastDiscoveryAt,new Date(now).toISOString());
  await saveLocalProjectStore(owner,{projects:[{...restored.projects[0],stage:"Applied",follow:"2026-12-31"}],scheduleHours:1,targetCountries:["MY"]});
  const afterOwnerEdit=await readLocalProjectStore(owner);
  assert.equal(afterOwnerEdit.projects.length,2);
  assert.equal(afterOwnerEdit.projects.find(p=>p.stage==="Applied")?.follow,"2026-12-31");
 }finally{
  if(previous===undefined)delete process.env.HOME;else process.env.HOME=previous;
  await rm(home,{recursive:true,force:true});
 }
});

test("opportunity service matching uses the correct published rates",()=>{
 assert.equal(rank({...lead,title:"Website content updates",brief:"Update homepage copy"},now).price,"From $79 USD");
 assert.equal(rank({...lead,title:"Mobile layout improvements",brief:"Responsive fixes"},now).price,"From $99 USD");
 assert.equal(rank({...lead,title:"Website redesign",brief:"Refresh layout and navigation"},now).price,"From $499 USD");
 assert.equal(rank({...lead,title:"Enquiry dashboard",brief:"Dashboard for website leads"},now).price,"From $350 USD");
 assert.equal(rank({...lead,title:"CRM and analytics support",brief:"Monthly CRM and analytics review"},now).price,"From $199 / month USD");
 assert.equal(rank({...lead,title:"Custom business application",brief:"Internal dashboard and workflow system"},now).price,"From $5,000 USD");
});

test("Jobicy public batch status is mapped without sending applications or using credentials",async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=(async()=>new Response(JSON.stringify({jobs:[{id:123,status:"closed"}]}),{status:200,headers:{"content-type":"application/json"}})) as typeof fetch;
 try{
  const statuses=await checkJobicyStatuses(["123"]);
  assert.equal(statuses.get("123"),"Closed");
 }finally{globalThis.fetch=original;}
});
