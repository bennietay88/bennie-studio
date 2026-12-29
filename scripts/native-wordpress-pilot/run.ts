import {applyProductionArt} from "../../src/lib/premiumProductionDesign.ts";
import {DESIGN_PACK_LIST} from "../../src/lib/designPacks.ts";
import {previewProductionPages} from "../../server/customProductionTheme.ts";
import {mkdir} from "node:fs/promises";
import {buildProductionTheme} from "../../server/customProductionTheme.ts";
import {ProductionBriefSchema,ProductionPlanSchema,createFoundation} from "../../src/lib/customProductionPlan.ts";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {provisionApprovedWordPress} from "../../server/nativeWordPressProvisioning.ts";

assert.equal(process.env.CI,"true","Disposable CI only");
const local="http://127.0.0.1:8080";
const origin="https://wp-pilot.example.com";
const password=process.env.PILOT_APP_PASSWORD;
assert.ok(password);
const generated=process.env.PILOT_THEME==="generated";
const projectId=generated?"00000000-0000-4000-8000-000000000001":"native-pilot";
const sourcePlan=generated?applyProductionArt(createFoundation(ProductionBriefSchema.parse({brand:"Bennie Studio generated pilot",industry:"Professional services",audience:"Business owners",goal:"Discuss your project requirements",services:[{title:"Consultation",body:"Plan a bespoke website."}],facts:["Consultations by appointment."],tone:"Professional",email:"pilot@example.com",primary:"#18304d",accent:"#ffc075",style:"editorial",extraRequirements:""})),"editorial_authority"):null;
const selectedPlan=sourcePlan?ProductionPlanSchema.parse({...sourcePlan,builderMode:process.env.PILOT_BUILDER_MODE==="elementor_pro"?"elementor_pro":"gutenberg"}):null;
const draft=selectedPlan?buildProductionTheme(projectId,1,selectedPlan):null;
const bytes=draft?Buffer.from(draft.zipBase64,"base64"):await readFile("/tmp/sitefoundry-pilot.zip");
const artifact={siteUrl:origin,themeSlug:draft?.slug||"sitefoundry-pilot",sha256:createHash("sha256").update(bytes).digest("hex"),builderMode:selectedPlan?.builderMode||"gutenberg",...(selectedPlan?{pageCount:selectedPlan.pages.length}:{})};
const request=async(input:string,init:RequestInit={})=>{
 const u=new URL(input);
 assert.equal(u.origin,origin);
 const r=await fetch(local+u.pathname+u.search,{...init,redirect:"error"});
 // Test adapter runs ONLY on the disposable loopback container. WordPress
 // advertises its actual HTTP origin; simulate the public HTTPS canonical origin
 // after verifying it. Production transport never permits loopback.
 if(u.pathname.endsWith("/health")&&r.ok){
  const data=await r.json();
  assert.equal(new URL(data.siteUrl).origin,local);
  return new Response(JSON.stringify({...data,siteUrl:origin}),{status:r.status,headers:{"Content-Type":"application/json"}});
 }
 return r;
};
let stored:any=null;
const db={from(table:string){assert.equal(table,"native_wordpress_deployments");return {
 async insert(row:any){if(stored)return {error:{code:"23505"}};stored={...row};return {error:null}},
 update(payload:any){const q={eq(){return q},select(){return q},async maybeSingle(){if(stored?.status!=="running")return {data:null,error:null};stored={...stored,...payload};return {data:{proposal_id:"pilot"},error:null}}};return q}
};}};
const auth="Basic "+Buffer.from("pilotadmin:"+password).toString("base64");
const payload={projectId,themeSlug:artifact.themeSlug,themeFilename:artifact.themeSlug+".zip",themeZipBase64:bytes.toString("base64")};
const noAuth=await fetch(local+"/wp-json/sitefoundry/v1/provision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
assert.ok([401,403].includes(noAuth.status));
const noBackup=await fetch(local+"/wp-json/sitefoundry/v1/provision",{method:"POST",headers:{Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify(payload)});
assert.equal(noBackup.status,409);
const result=await provisionApprovedWordPress({db,proposalId:projectId,reviewAt:"fixture-review",artifact,assertApproved:async()=>{},request,encryptionKey:Buffer.alloc(32,4).toString("base64")},{confirm:true,isolated:true,username:"pilotadmin",applicationPassword:password,themeZipBase64:payload.themeZipBase64});
assert.equal(result.status,"verified");
assert.equal(stored.status,"verified");
assert.equal(stored.result?.builderMode,artifact.builderMode);
if(artifact.builderMode==="elementor_pro"){
 assert.equal(stored.result?.elementorPagesSeeded,selectedPlan?.pages.length);
 assert.equal(stored.result?.elementorLicenseStatus,"not_assessed");
 assert.equal(stored.result?.elementorThemeBuilderTemplates,"not_imported");
}
assert.ok(stored.recovery_encrypted&&stored.recovery_sha256);
assert.match(await (await fetch(local+"/")).text(),generated?/Bennie Studio generated pilot/:/Bennie Studio pilot home/);
if(generated&&artifact.builderMode==="elementor_pro"){
 const builder=await (await fetch(local+"/wp-json/sitefoundry/v1/builder",{headers:{Authorization:auth}})).json();
 assert.equal(builder.ok,true);
 assert.equal(builder.elementorCoreActive,true);
 assert.equal(builder.elementorProActive,true);
 const seeded=stored.result;
 assert.equal(seeded.builderMode,"elementor_pro");
 assert.equal(seeded.elementorPagesSeeded,selectedPlan?.pages.length);
}else if(generated){
 const seededResponse=await fetch(local+"/wp-json/wp/v2/pages?context=edit&per_page=100",{headers:{Authorization:auth}});
 assert.equal(seededResponse.status,200,"Seeded WordPress pages should be readable by the authorised site owner");
 const seededPages=await seededResponse.json();
 const home=seededPages.find((entry:any)=>entry.slug==="home");
 const contact=seededPages.find((entry:any)=>entry.slug==="contact");
 assert.ok(home&&contact,"The approved site should seed its Home and Contact pages");
 assert.match(home.content.raw,/<!-- wp:group/,"Home page sections should be native Gutenberg groups");
 assert.match(home.content.raw,/<!-- wp:heading/,"Home page headings should be native Gutenberg heading blocks");
 assert.match(home.content.raw,/<!-- wp:columns/,"Multi-column page sections should be native Gutenberg columns");
 const templatesResponse=await fetch(local+"/wp-json/wp/v2/templates?context=edit&per_page=100",{headers:{Authorization:auth}});
 assert.equal(templatesResponse.status,200,"Block theme templates should be available through the WordPress Site Editor API");
 const templates=await templatesResponse.json();
 const frontPageTemplate=templates.find((entry:any)=>entry.slug==="front-page");
 assert.ok(frontPageTemplate,"The generated block theme should register a front-page template");
 assert.match(frontPageTemplate.content.raw,/<!-- wp:template-part/,"The front-page template should use reusable block template parts");
}
const health=await (await fetch(local+"/wp-json/sitefoundry/v1/health",{headers:{Authorization:auth}})).json();
assert.equal(health.projectId,projectId);
assert.equal(health.activeTheme,artifact.themeSlug);
if(artifact.builderMode==="elementor_pro"){
 assert.equal(health.builder?.mode,"elementor_pro");
 assert.equal(health.builder?.elementorCoreActive,true);
 assert.equal(health.builder?.elementorProActive,true);
 assert.equal(health.builder?.elementorPagesSeeded,selectedPlan?.pages.length);
 assert.equal(health.builder?.elementorLicenseStatus,"not_assessed");
 assert.equal(health.builder?.elementorThemeBuilderTemplates,"not_imported");
}else assert.equal(health.builder?.mode||"gutenberg","gutenberg");
const other=await fetch(local+"/wp-json/sitefoundry/v1/backup",{method:"POST",headers:{Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify({projectId:"unrelated-project"})});
assert.equal(other.status,409);
console.log("Actual disposable WordPress connector: backup, install, seed, homepage, project ownership and rejection verified.");

if(generated){
 const formPageResponse=await fetch(local+"/wp-json/wp/v2/pages",{
  method:"POST",
  headers:{Authorization:auth,"Content-Type":"application/json"},
  body:JSON.stringify({
   title:"Growth Core enquiry pilot",
   slug:"growth-core-pilot-enquiry",
   status:"publish",
   content:'[bennie_growth_form form_id="pilot-contact"]',
  }),
 });
 assert.equal(formPageResponse.status,201,"Growth Core shortcode page should be creatable on the isolated site");
 const formPage=await formPageResponse.json();
 assert.equal(formPage.slug,"growth-core-pilot-enquiry");
 const {chromium}=await import("@playwright/test");
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try{
  const page=await browser.newPage({viewport:{width:375,height:812}});
  await page.goto(local+"/growth-core-pilot-enquiry/",{waitUntil:"networkidle"});
  assert.equal(await page.locator("form[data-bgc-form]").count(),1,"Growth Core shortcode must render a real form");
  await page.waitForFunction(()=>Boolean((document.querySelector('input[name="bgc_token"]') as HTMLInputElement | null)?.value));
  await page.waitForTimeout(2200);
  await page.locator('input[name="name"]').fill("Avery Example");
  await page.locator('input[name="email"]').fill("avery@example.test");
  await page.locator('input[name="phone"]').fill("+60123456789");
  await page.locator('textarea[name="message"]').fill("Please contact me about a managed website project.");
  await page.locator('input[name="consent"]').check();
  const usedToken=await page.locator('input[name="bgc_token"]').inputValue();
  await page.locator('button[type="submit"]').click();
  await page.getByText("Thank you. Your enquiry has been received.").waitFor({timeout:10000});
  assert.equal(await page.locator('input[name="name"]').inputValue(),"","Successful submit should reset the form");
  const replayStatus=await page.evaluate(async(token:string)=>{
   const config=(window as any).BennieGrowthCore;
   const response=await fetch(config.restUrl+"forms",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    credentials:"same-origin",
    body:JSON.stringify({token,form_id:"pilot-contact",name:"Replay Attempt",email:"replay@example.test",phone:"",message:"This replay must be rejected.",consent:true,website:"",source_url:window.location.href}),
   });
   return response.status;
  },usedToken);
  assert.equal(replayStatus,403,"A consumed form token must reject concurrent or later replay");
  console.log("Bennie Growth Core: shortcode, same-origin token, lead storage, confirmation and one-time replay rejection verified.");

  const adminPage=await browser.newPage({viewport:{width:1280,height:900}});
  await adminPage.goto(local+"/wp-login.php");
  await adminPage.locator("#user_login").fill("pilotadmin");
  await adminPage.locator("#user_pass").fill(process.env.PILOT_ADMIN_PASSWORD||"disposable-ci-only-password");
  await adminPage.locator("#wp-submit").click();
  await adminPage.waitForURL(/wp-admin/);
  await adminPage.goto(local+"/wp-admin/admin.php?page=bennie-growth-core");
  await adminPage.getByRole("heading",{name:"Bennie Leads"}).waitFor();
  await adminPage.getByText("Avery Example",{exact:true}).waitFor();
  await adminPage.getByText("avery@example.test",{exact:true}).waitFor();
  await adminPage.getByText("View consent",{exact:true}).first().click();
  await adminPage.getByRole("table").getByText("I agree that this business may use my details to respond to this enquiry.",{exact:true}).waitFor();
  await adminPage.getByRole("button",{name:"Update",exact:true}).first().waitFor();
  assert.ok(await adminPage.getByText(/Sent|Failed/).count()>0,"Lead notification result must be visible to the site administrator");
  console.log("Bennie Growth Core: administrator inbox, lead details and notification state verified.");
  await page.goto(local+"/",{waitUntil:"networkidle"});
  assert.equal(await page.locator("main#main").count(),1,"The generated theme should render a semantic main landmark");
  assert.equal(await page.getByRole("navigation",{name:"Main navigation"}).count(),1,"The generated WordPress menu should expose an accessible navigation landmark");
  if(artifact.builderMode==="elementor_pro"){
   assert.match(await page.locator("header").innerText(),/Bennie Studio generated pilot/);
   await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Services",exact:true}).click();
   await page.waitForLoadState("networkidle");
   assert.equal(new URL(page.url()).pathname,"/services/","Elementor-compatible fallback navigation should reach the seeded Services page");
   assert.ok(await page.locator('meta[name="description"]').count()>0);
   await page.setViewportSize({width:375,height:812});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Elementor-compatible fallback mobile overflow");
   await page.setViewportSize({width:1280,height:900});
  }else{
   assert.equal(await page.locator("main h1").count(),1);
   assert.equal(await page.locator("main .bs-hero.bs-v-editorial_split").count(),1);
   assert.equal(await page.locator("main#main").count(),1,"The block template should render a semantic main landmark");
   assert.equal(await page.locator('a.bs-skip[href="#main"]').count(),1,"The block template should include a skip link");
   assert.equal(await page.locator("main .wp-block-group.bs-section.bs-hero").count(),1,"The generated homepage should render a real Gutenberg group");
   assert.equal(await page.getByRole("navigation",{name:"Main navigation"}).count(),1,"The generated WordPress menu should expose an accessible navigation landmark");
   assert.equal(await page.locator("main .bs-v-editorial_list").count()>0,true);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Mobile page overflow");
   assert.equal(await page.locator('main a[href="mailto:pilot@example.com"]').count()>0,true);
   await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Services",exact:true}).click();
   await page.waitForLoadState("networkidle");
   assert.match(await page.locator("main").innerText(),/Consultation/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Services mobile overflow");
   await page.setViewportSize({width:1280,height:900});
   await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Contact",exact:true}).click();
   assert.equal(await page.locator('main a[href="mailto:pilot@example.com"]').count(),1);
   assert.ok(await page.locator('meta[name="description"]').count()>0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Desktop overflow");
   }
  const fixture=createFoundation(ProductionBriefSchema.parse({brand:"Bennie Studio study",industry:"Professional services",audience:"Business owners",goal:"Discuss your next project",services:[{title:"Planning",body:"Discuss the proposed requirements."},{title:"Design",body:"Agree the website direction."},{title:"Development",body:"Deliver the agreed project scope."}],facts:["Consultations by appointment."],tone:"Professional",email:"pilot@example.com",primary:"#18304d",accent:"#ffc075",style:"editorial"}));
  await mkdir("/tmp/premium-production-captures",{recursive:true});
  const signatures=new Set<string>();
  for(const pack of DESIGN_PACK_LIST){const plan=applyProductionArt(fixture,pack.id),html=previewProductionPages(plan)[0].html;for(const width of [375,1280]){
   await page.setViewportSize({width,height:900});await page.setContent(html,{waitUntil:"load"});await page.evaluate(()=>document.fonts.ready);
   assert.equal(await page.locator("main h1").count(),1,pack.id);assert.equal(await page.locator("main .bs-v-"+plan.pages[0].sections[0].layout).count()>0,true,pack.id);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),pack.id+" overflow at "+width);
   const signature=await page.locator("main").evaluate(el=>Array.from(el.children).map(s=>s.className+":"+Math.round(s.getBoundingClientRect().height)).join("|"));if(width===1280)signatures.add(signature);
   await page.screenshot({path:"/tmp/premium-production-captures/"+pack.id+"-"+width+".png",fullPage:true});
  }}
  assert.ok(signatures.size>=10,"Rendered structure variation required");console.log("24 premium pack desktop/mobile preview renders verified; screenshot captures retained.");
 }finally{await browser.close();}
 console.log("Generated theme: actual WordPress multi-page navigation, metadata, contact action and mobile/desktop rendering verified.");
}
