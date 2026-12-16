import assert from "node:assert/strict";
import test from "node:test";
import {publicSeoUrl,seedSeoRun,seoBatch,seoSummary,inspectSeo} from "../server/localSeoHealth.js";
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
