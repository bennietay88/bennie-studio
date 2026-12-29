import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {ProductionBriefSchema,ProductionPlanSchema,ProductionMinutesSchema,createFoundation,assessProduction,emptyProductionMinutes,totalRecordedMinutes,validatePlanForBrief} from "../src/lib/customProductionPlan";
import {buildProductionTheme,makeProductionZip,previewProductionPages} from "../server/customProductionTheme";
import {approvedWordPressZip} from "../server/nativeWordPressProvisioning";
import {parseWordPressArtifact} from "../src/lib/wordpressDelivery";
const project="00000000-0000-4000-8000-000000000001";
const brief=ProductionBriefSchema.parse({brand:"Orchid Advisory",industry:"Professional services",audience:"Business owners",goal:"Discuss your business requirements",services:[{title:"Consultation",body:"Discuss your project and agree its scope."}],facts:["We provide consultation by appointment."],tone:"Professional",email:"hello@example.com",primary:"#213b55",accent:"#ffcb77",style:"editorial",extraRequirements:"Review booking integration separately."});
function unpack(zip:Buffer){
 const files=new Map<string,string>();let offset=0;
 while(zip.readUInt32LE(offset)===0x04034b50){const size=zip.readUInt32LE(offset+18),len=zip.readUInt16LE(offset+26),extra=zip.readUInt16LE(offset+28),name=zip.subarray(offset+30,offset+30+len).toString(),start=offset+30+len+extra;files.set(name,zip.subarray(start,start+size).toString());offset=start+size;}
 assert.equal(zip.readUInt32LE(offset),0x02014b50);assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);assert.equal(zip.readUInt16LE(zip.length-12),files.size);return files;
}
test("complete brief generates a branded four-page foundation without invented proof",()=>{
 const plan=createFoundation(brief);assert.equal(plan.pages.length,4);assert.deepEqual(plan.pages.map(p=>p.slug),["home","services","about","contact"]);
 assert.equal(validatePlanForBrief(brief,plan),true);assert.equal(validatePlanForBrief(brief,{...plan,email:"other@example.com"}),false);
 assert.equal(assessProduction(plan).blockers.length,0);assert.ok(plan.reviewNotes.some(x=>x.includes("WooCommerce")));
 const html=previewProductionPages(plan);assert.match(html[0].html,/Orchid Advisory/);assert.match(html[0].html,/Content-Security-Policy/);assert.match(html[0].html,/mailto:hello@example.com/);
 assert.doesNotMatch(html[0].html,/award-winning|guaranteed sales|<script/i);
});
test("theme archives are deterministic, version-specific, bounded and compatible with native provisioning",()=>{
 const plan=createFoundation(brief),a=buildProductionTheme(project,1,plan),b=buildProductionTheme(project,1,plan),c=buildProductionTheme(project,2,plan);
 assert.equal(a.sha256,b.sha256);assert.notEqual(a.sha256,c.sha256);
 const zip=Buffer.from(a.zipBase64,"base64");assert.equal(createHash("sha256").update(zip).digest("hex"),a.sha256);
 const files=unpack(zip),slug=a.slug;
 assert.equal(files.size,15);assert.match(files.get(slug+"/style.css")!,/Theme Name: Bennie Growth Custom/);
 assert.match(files.get(slug+"/functions.php")!,/function sitefoundry_seed_pages/);
 assert.match(files.get(slug+"/functions.php")!,/register_block_pattern_category/);
 assert.match(files.get(slug+"/parts/header.html")!,/<!-- wp:html -->[\\s\\S]*<nav aria-label="Main navigation"/);
 assert.match(files.get(slug+"/parts/header.html")!,/<a href="\\/">Home<\\/a>/);\n assert.match(files.get(slug+"/parts/header.html")!,/<a href="\\/services\\/">Services<\\/a>/);\n assert.match(files.get(slug+"/parts/header.html")!,/<a href="\\/about\\/">About<\\/a>/);\n assert.match(files.get(slug+"/parts/header.html")!,/<a href="\\/contact\\/">Contact<\\/a>/);
 assert.doesNotMatch(files.get(slug+"/parts/header.html")!,/<!-- wp:navigation(?:-link)?/);
 assert.match(files.get(slug+"/parts/footer.html")!,/<!-- wp:paragraph/);
 for(const template of ["front-page","page","index","404"]){
  const templateFile=files.get(slug+"/templates/"+template+".html");
  assert.ok(templateFile,"Missing block template: "+template);
  assert.match(templateFile!,/<!-- wp:template-part/);
  assert.match(templateFile!,/href="#main"/);
  assert.match(templateFile!,/id="main"/);
  assert.ok(templateFile!.includes('"slug":"header"'),"Template omits reusable header: "+template);
 }
 assert.match(files.get(slug+"/templates/page.html")!,/<!-- wp:post-content/);
 const themeJson=JSON.parse(files.get(slug+"/theme.json")!);
 assert.equal(themeJson.version,3);
 assert.equal(themeJson.settings.color.palette.find((entry:any)=>entry.slug==="brand").color,plan.primary);
 assert.equal(themeJson.settings.color.palette.find((entry:any)=>entry.slug==="accent").color,plan.accent);
 assert.deepEqual(themeJson.templateParts.map((entry:any)=>entry.name),["header","footer"]);
 assert.match(files.get(slug+"/editor-style.css")!,/editor-styles-wrapper/);
 for(const pattern of ["hero","services","faq"]){
  const patternFile=files.get(slug+"/patterns/"+pattern+".php");
  assert.ok(patternFile,"Missing Growth pattern: "+pattern);
  assert.match(patternFile!,/Categories: bennie-growth/);
  assert.ok(patternFile!.includes(slug+"/"+pattern),"Pattern slug is not namespaced: "+pattern);
 }
 const manifest=JSON.parse(files.get(slug+"/pages.json")!);assert.equal(manifest.pages.length,4);assert.equal(manifest.owner,project);
 assert.match(manifest.pages[0].html,/<!-- wp:group/);
 assert.match(manifest.pages[0].html,/<!-- wp:heading/);
 assert.match(manifest.pages[0].html,/<!-- wp:columns/);
 assert.equal(approvedWordPressZip({siteUrl:"https://client.example.com",themeSlug:slug,sha256:a.sha256},a.zipBase64).length,zip.length);
 assert.throws(()=>makeProductionZip({"../bad.php":"bad"}),/Invalid generated ZIP path/);
});
test("rendered components escape arbitrary content and reject unsafe assets and invalid page structure",()=>{
 const p=createFoundation(brief);p.pages[0].sections[0].title='<script>alert("x")</script>';const html=previewProductionPages(p)[0].html;
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 p.pages[0].sections[0].title="[untrusted_shortcode]";const escaped=previewProductionPages(p)[0].html;assert.match(escaped,/&#91;untrusted_shortcode&#93;/);assert.ok(!escaped.includes("[untrusted_shortcode]"));
 const plan=createFoundation(brief),hero=plan.pages[0].sections[0];if(hero.kind!=="hero")throw Error("fixture");
 for(const image of ["javascript:alert(1)","http://example.com/x.jpg","https://127.0.0.1/x.jpg","https://private.local/x.jpg"]){assert.equal(ProductionPlanSchema.safeParse({...plan,pages:[{...plan.pages[0],sections:[{...hero,image,alt:"Approved image"},...plan.pages[0].sections.slice(1)]},...plan.pages.slice(1)]}).success,false);}
 plan.pages[1].slug="home";assert.equal(ProductionPlanSchema.safeParse(plan).success,false);
 const invalid=createFoundation(brief);invalid.pages[0].sections[0].title="Lorem ipsum";assert.ok(assessProduction(invalid).blockers.length);assert.throws(()=>buildProductionTheme(project,1,invalid),/QA blockers/);
});
test("actual timing distinguishes missing stages from zero and stays separate from archive identity",()=>{
 const times=emptyProductionMinutes();times.brief=15;times.build=60;times.qa=0;assert.deepEqual(totalRecordedMinutes(times),{recordedStages:3,totalMinutes:75,complete:false});assert.equal(ProductionMinutesSchema.safeParse({...times,build:-1}).success,false);assert.equal(ProductionMinutesSchema.safeParse({...times,build:1.5}).success,false);
});


test("Elementor Pro option exports editable Elementor pages and Theme Builder templates without bundling plugins",()=>{
 const defaultPlan=createFoundation(brief);
 assert.equal(defaultPlan.builderMode,"gutenberg");
 const plan=ProductionPlanSchema.parse({...defaultPlan,builderMode:"elementor_pro",logo:"https://assets.example.com/brand.svg"});
 const a=buildProductionTheme(project,7,plan),b=buildProductionTheme(project,7,plan);
 assert.equal(a.sha256,b.sha256,"Elementor ZIP should be deterministic");
 const zip=Buffer.from(a.zipBase64,"base64");
 assert.equal(createHash("sha256").update(zip).digest("hex"),a.sha256);
 const files=unpack(zip),slug=a.slug;
 assert.equal(files.size,16);
 assert.match(files.get(slug+"/style.css")!,/Elementor Compatible/);
 const functions=files.get(slug+"/functions.php")!;
 assert.match(functions,/elementor\/theme\/register_locations/);
 assert.match(functions,/ELEMENTOR_PRO_VERSION/);
 assert.match(functions,/Elementor Core and Elementor Pro must both be installed and active/);
 assert.match(files.get(slug+"/header.php")!,/elementor_theme_do_location\('header'\)/);
 assert.match(files.get(slug+"/footer.php")!,/elementor_theme_do_location\('footer'\)/);
 const manifest=JSON.parse(files.get(slug+"/pages.json")!);
 assert.equal(manifest.builderMode,"elementor_pro");
 assert.equal(manifest.logo,"https://assets.example.com/brand.svg");
 assert.equal(manifest.pages.length,4);
 const home=manifest.pages.find((page:any)=>page.slug==="home");
 assert.ok(home.elementorContent.length>0);
 const pageTemplate=JSON.parse(files.get(slug+"/elementor/pages/home.json")!);
 assert.equal(pageTemplate.type,"page");
 assert.equal(pageTemplate.version,"0.4");
 assert.ok(Array.isArray(pageTemplate.content));
 const header=JSON.parse(files.get(slug+"/elementor/templates/header.json")!);
 const footer=JSON.parse(files.get(slug+"/elementor/templates/footer.json")!);
 assert.equal(header.type,"header");
 assert.equal(footer.type,"footer");
 const headerWidgetTypes=new Set<string>();
 const collectHeader=(nodes:any[])=>{for(const node of nodes){if(node.widgetType)headerWidgetTypes.add(node.widgetType);if(Array.isArray(node.elements))collectHeader(node.elements);}};
 collectHeader(header.content);
 assert.ok(headerWidgetTypes.has("image"),"Approved logo should appear as an editable Elementor image widget");
 assert.ok(headerWidgetTypes.has("nav-menu"),"Header should use Elementor Pro Nav Menu widget");
 assert.match(files.get(slug+"/header.php")!,/bs-site-logo/);
 const ids:string[]=[];
 const collect=(nodes:any[])=>{for(const node of nodes){assert.match(node.id,/^[a-f0-9]{8}$/);ids.push(node.id);if(Array.isArray(node.elements))collect(node.elements);}};
 collect(pageTemplate.content);
 assert.equal(new Set(ids).size,ids.length,"Every Elementor container/widget ID must be unique within a page");
 const widgetTypes=new Set<string>();
 const collectWidgets=(nodes:any[])=>{for(const node of nodes){if(node.widgetType)widgetTypes.add(node.widgetType);if(Array.isArray(node.elements))collectWidgets(node.elements);}};
 collectWidgets(pageTemplate.content);
 for(const widget of ["heading","text-editor","button"])assert.ok(widgetTypes.has(widget),"Missing native Elementor widget "+widget);
 assert.match(files.get(slug+"/elementor/README.txt")!,/Elementor Core first/);
 assert.match(files.get(slug+"/elementor/README.txt")!,/not bundle, resell, or include Elementor Pro/);
 assert.ok(![...files.keys()].some(path=>/elementor-pro.*\.zip|license|licence-key/i.test(path)),"No Elementor Pro plugin or licence may be bundled");
 assert.throws(()=>makeProductionZip({[slug+"/elementor/../escape.json"]:"bad"}),/Invalid generated ZIP path/);
});

test("Growth Core contact mode exports the shortcode while keeping preview and capability state truthful",()=>{
 const plan=ProductionPlanSchema.parse({...createFoundation(brief),contactMode:"growth_core_form"});
 const contactPreview=previewProductionPages(plan).find(p=>p.slug==="contact");
 assert.ok(contactPreview);
 assert.match(contactPreview!.html,/bs-form-preview/);
 assert.doesNotMatch(contactPreview!.html,/\[bennie_growth_form/);
 const archive=buildProductionTheme(project,3,plan);
 const files=unpack(Buffer.from(archive.zipBase64,"base64"));
 const manifest=JSON.parse(files.get(archive.slug+"/pages.json")!);
 assert.equal(manifest.contactMode,"growth_core_form");
 const contactPage=manifest.pages.find((p:any)=>p.slug==="contact");
 assert.match(contactPage.html,/\[bennie_growth_form form_id="contact"\]/);
 assert.doesNotMatch(manifest.pages.find((p:any)=>p.slug==="home").html,/\[bennie_growth_form/);
 assert.match(manifest.pages.find((p:any)=>p.slug==="home").html,/href="\/contact\//);
 const emailOnly=ProductionPlanSchema.parse(createFoundation(brief));
 assert.equal(emailOnly.contactMode,"email_link");
 const emailArchive=buildProductionTheme(project,4,emailOnly);
 const emailFiles=unpack(Buffer.from(emailArchive.zipBase64,"base64"));
 const emailManifest=JSON.parse(emailFiles.get(emailArchive.slug+"/pages.json")!);
 assert.match(emailManifest.pages.find((p:any)=>p.slug==="contact").html,/mailto:hello@example.com/);
});

test("WordPress builder selection is retained in the approved deployment artifact",()=>{
 const legacy=parseWordPressArtifact({siteUrl:"https://client.example.com",themeSlug:"sitefoundry-client",sha256:"a".repeat(64)});
 assert.deepEqual(legacy,{siteUrl:"https://client.example.com",themeSlug:"sitefoundry-client",sha256:"a".repeat(64),builderMode:"gutenberg"});
 const elementor=parseWordPressArtifact({siteUrl:"https://client.example.com",themeSlug:"sitefoundry-client",sha256:"b".repeat(64),builderMode:"elementor_pro",pageCount:4});
 assert.deepEqual(elementor,{siteUrl:"https://client.example.com",themeSlug:"sitefoundry-client",sha256:"b".repeat(64),builderMode:"elementor_pro",pageCount:4});
 assert.equal(parseWordPressArtifact({siteUrl:"https://client.example.com",themeSlug:"sitefoundry-client",sha256:"c".repeat(64),builderMode:"wordpress_composer"}),null);
 assert.equal(parseWordPressArtifact({siteUrl:"https://client.example.com",themeSlug:"sitefoundry-client",sha256:"d".repeat(64),builderMode:"elementor_pro",pageCount:99}),null);
});
