import assert from "node:assert/strict";
import test from "node:test";
import {publicSeoUrl,seedSeoRun,seoBatch,seoSummary,inspectSeo,recoveryImport,updateRecovery,recoveryEvidence} from "../server/localSeoHealth.js";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";
test("SEO crawler restricts URL requests to public first-party routes",()=>{
 assert.equal(publicSeoUrl("https://resources.bennietay.com/admin"),null);
 assert.equal(publicSeoUrl("https://resources.bennietay.com/api/test"),null);
 assert.equal(publicSeoUrl("https://evil.example/path"),null);
 assert.equal(publicSeoUrl("https://resources.bennietay.com:444/path"),null);
 assert.equal(publicSeoUrl("https://resources.bennietay.com/path?token=x"),null);
 assert.equal(publicSeoUrl("http://bennietay.com/old"),"http://bennietay.com/old");
 assert.equal(publicSeoUrl("/guide#foo","https://resources.bennietay.com/"),"https://resources.bennietay.com/guide");
 assert.ok(localWorkspaceApiAllowed("GET","/api/local-workspace/seo-health"));
 assert.ok(localWorkspaceApiAllowed("POST","/api/local-workspace/seo-health"));
 assert.equal(localWorkspaceApiAllowed("DELETE","/api/local-workspace/seo-health"),false);
});
test("SEO crawl discovers missing links outside the sitemap, never auto-follows redirects",async()=>{
 const root="https://resources.bennietay.com";
 const visited:string[]=[];
 const fixture:typeof fetch=async(input,options)=>{
  const url=String(input);visited.push(url);assert.equal(options?.redirect,"manual");
  if(url===root+"/missing")return new Response("Missing",{status:404});
  if(url===root+"/old")return new Response(null,{status:301,headers:{location:"/missing"}});
  if(url===root+"/external")return new Response(null,{status:301,headers:{location:"https://evil.example"}});
  if(url===root+"/")return new Response('<html><title>Shop</title><link href="'+root+'/" rel="canonical"><meta content="Shop resources" name="description"><h1>Shop</h1><a href="/missing">Missing</a><a href="/old">Old</a><a href="/external">External</a></html>',{headers:{"content-type":"text/html"}});
  return new Response("Not found",{status:404});
 };
 let run=seedSeoRun(root+"/old");
 run={...run,queue:[{url:root+"/",source:"seed"}]};
 run=await seoBatch(run,fixture);run=await seoBatch(run,fixture);
 const s=seoSummary(run);assert.equal(s.missing,1);assert.equal(s.redirects,2);assert.equal(s.pending,0);
 assert.equal(s.broken[0].to,root+"/missing");assert.equal(run.rows.find(r=>r.url===root+"/")?.canonical,root+"/");
 assert.ok(visited.every(v=>v.startsWith(root)));
 const bad=await inspectSeo({url:root+"/external",source:"seed"},fixture);assert.equal(bad.redirect,null);
});

test("GSC recovery import retains excluded first-party URLs, redacts queries, deduplicates and preserves decisions",()=>{
 const root="https://resources.bennietay.com";
 const original=recoveryImport('URL,Last crawled\n'+root+'/legacy,2026-12-11\nhttps://admin.bennietay.com/login,2026-12-10\n'+root+'/old?token=secret,2026-12-09\nhttps://example.org/unrelated');
 assert.equal(original.length,3);assert.equal(original.filter(r=>r.eligible).length,1);
 assert.ok(!JSON.stringify(original).includes("secret"));
 assert.throws(()=>updateRecovery(original,{url:root+"/legacy",decision:"redirect",target:"https://example.org/",note:"Not first party"}));
 assert.throws(()=>updateRecovery(original,{url:root+"/legacy",decision:"retain_404",note:""}));
 const edited=updateRecovery(original,{url:root+"/legacy",decision:"redirect",target:root+"/replacement",note:"Equivalent replacement"});
 assert.deepEqual(recoveryImport(root+"/legacy",edited),edited);
 assert.equal(recoveryEvidence(edited[0],[]),"unverified");
 const source={url:root+"/legacy",source:"import",status:308,redirect:root+"/replacement",issues:["redirect"],title:"",canonical:null,links:[],checkedAt:new Date().toISOString()};
 const target={...source,url:root+"/replacement",status:200,redirect:null,issues:[],canonical:root+"/replacement",title:"Replacement"};
 assert.equal(recoveryEvidence(edited[0],[source]),"redirect_review");
 assert.equal(recoveryEvidence(edited[0],[source,target]),"redirect_verified");
 assert.equal(recoveryEvidence(edited[0],[source,{...target,issues:["noindex_review"]}]),"redirect_review");
 const retired=updateRecovery(edited,{url:root+"/legacy",decision:"retain_404",note:"Permanently discontinued without replacement"});
 assert.equal(recoveryEvidence(retired[0],[{...source,status:404,redirect:null}]),"intentional_removal");
});
test("large sitemap is not silently truncated at the ordinary page link limit",async()=>{
 const root="https://bennietay.com";
 const xml="<urlset>"+Array.from({length:300},(_,i)=>"<url><loc>"+root+"/post-"+i+"</loc></url>").join("")+"</urlset>";
 const result=await inspectSeo({url:root+"/sitemap.xml",source:"seed"},async()=>new Response(xml,{headers:{"content-type":"application/xml"}}));
 assert.equal(result.links.length,300);assert.ok(!result.issues.includes("link_limit"));
});

test("query variants remain distinct without storing query values",()=>{
 const rows=recoveryImport("URL,Last crawled\nhttps://bennietay.com/old?token=first,2026-12-01\nhttps://bennietay.com/old?token=second,2026-12-02");
 assert.equal(rows.length,2);assert.ok(rows.every(x=>!x.eligible));assert.equal(rows[0].lastCrawled,"2026-12-01");
 assert.ok(!JSON.stringify(rows).includes("token="));
 assert.equal(recoveryImport("https://bennietay.com/old?token=first,2026-12-03",rows)[0].lastCrawled,"2026-12-03");
});