import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const startup = readFileSync(new URL("../public/public-start.js", import.meta.url), "utf8");
const tags = [...html.matchAll(/<img[^>]*data-bt-home-src="([^"]+)"[^>]*>/g)];
function runStartup({hostname="app.bennietay.com",pathname="/",maintenance=false}={}) {
 const attributes = new Map();
 const images = tags.map(([,url])=>({fetchPriority:"auto",loading:"",src:"",getAttribute(name){return name==="data-bt-home-src"?url:null;}}));
 const shell = {hidden:true,getAttribute(){return null;},querySelector(selector){return selector==="img[data-bt-home-src]"?images[0]:null;},querySelectorAll(selector){return selector==="img[data-bt-home-src]"?images:[];}};
 const appended=[];
 const document={currentScript:{getAttribute:name=>name==="data-bt-home-module"?"/assets/BrandLedLandingPage-test.js":null},documentElement:{setAttribute:(name,value)=>attributes.set(name,value)},head:{appendChild:node=>appended.push(node)},getElementById:id=>id==="bt-public-start"?shell:null,createElement:tag=>({tag})};
 vm.runInNewContext(startup,{document,location:{hostname,pathname},sessionStorage:{getItem:()=>JSON.stringify({maintenanceMode:maintenance})}});
 return {attributes,appended,images,shell};
}
test("homepage service visual contains no sample image requests",()=>{
 assert.equal(tags.length,0);
 assert.match(html,/YOUR WEBSITE, TAKEN CARE OF/);
 assert.doesNotMatch(html,/flagship-renovation|data-bt-home-src/);
});
test("platform homepage reveals service visual and preloads only its module",()=>{
 const {attributes,appended,images,shell}=runStartup();
 assert.equal(shell.hidden,false);assert.equal(images.length,0);
 assert.equal(attributes.has("data-bt-public-start"),true);assert.equal(appended.length,1);
});
test("dashboard never requests homepage samples or module",()=>{
 const {attributes,appended,images,shell}=runStartup({pathname:"/dashboard"});
 assert.equal(shell.hidden,true);assert.ok(images.every(i=>i.src===""));assert.equal(attributes.has("data-bt-public-start"),false);assert.equal(appended.length,0);
});
test("customer domains and maintenance mode never request homepage samples",()=>{
 for(const options of [{hostname:"client.example"},{maintenance:true}]){const result=runStartup(options);assert.ok(result.images.every(i=>i.src===""));assert.equal(result.appended.length,0);}
});
