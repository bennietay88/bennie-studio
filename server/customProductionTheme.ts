import {premiumProductionCss} from "./premiumProductionCss.js";
import {createHash} from "node:crypto";
import {ProductionPlanSchema,assessProduction,type ProductionPlan} from "../src/lib/customProductionPlan.js";
import {MAX_WORDPRESS_THEME_BYTES} from "../src/lib/wordpressDelivery.js";
const esc=(s:unknown)=>String(s??"").replace(/[&<>"'\[\]]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;","[":"&#91;","]":"&#93;"}[c]!));
const paragraphs=(s:string)=>s.split(/\n+/).map(x=>"<p>"+esc(x)+"</p>").join("");
function contrast(hex:string){const [r,g,b]=[1,3,5].map(i=>{const x=parseInt(hex.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b>.179?"#111111":"#ffffff";}
export function productionCss(p:ProductionPlan){
 const serif=p.style==="editorial"?"Georgia,serif":"system-ui,-apple-system,sans-serif";
 return `:root{--brand:${p.primary};--accent:${p.accent};--on-brand:${contrast(p.primary)};--on-accent:${contrast(p.accent)};--ink:#17212c;--paper:#fff;--surface:#f4f6f8;--radius:${p.style==="modern"?"18px":p.style==="minimal"?"4px":"0px"}}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.65 system-ui,-apple-system,sans-serif}a{color:inherit}a:focus-visible,summary:focus-visible{outline:3px solid currentColor;outline-offset:4px}header,footer{padding:24px max(6vw,20px);background:var(--surface)}header{display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:center}header strong{font-size:22px}nav{display:flex;flex-wrap:wrap;gap:18px}nav a{text-decoration:none;font-weight:600}nav a:hover{text-decoration:underline}main{max-width:1440px;margin:auto}.bs-section{padding:clamp(38px,7vw,96px) max(6vw,20px)}.bs-section h1,.bs-section h2{font-family:${serif};line-height:1.14;letter-spacing:-.035em;margin:0 0 20px}.bs-section h1{font-size:clamp(38px,6vw,78px)}.bs-section h2{font-size:clamp(28px,4vw,48px)}.bs-section p{max-width:72ch;overflow-wrap:anywhere}.bs-hero{background:var(--brand);color:var(--on-brand);display:grid;grid-template-columns:minmax(0,1fr);gap:30px;align-items:center}.bs-hero.has-image,.bs-image{grid-template-columns:1.1fr 1fr;display:grid;gap:36px;align-items:center}.bs-hero img,.bs-image img{width:100%;height:auto;max-height:520px;object-fit:cover;border-radius:var(--radius)}.bs-button{display:inline-block;background:var(--accent);color:var(--on-accent);border:2px solid currentColor;border-radius:var(--radius);padding:13px 22px;font-weight:700;text-decoration:none;margin-top:12px}.bs-cards{background:var(--surface)}.bs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:18px}.bs-card{background:#fff;border:1px solid #d7dee6;border-radius:var(--radius);padding:25px}.bs-card h3{font-size:21px;margin:0 0 12px}.bs-faq details{border-bottom:1px solid #cfd7df;padding:15px 0}.bs-faq summary{cursor:pointer;font-weight:650}.bs-contact{background:var(--brand);color:var(--on-brand)}.bs-form-preview{max-width:680px;padding:24px;background:#fff;color:#17212c;border:1px solid #d7dee6;border-radius:var(--radius)}.bs-form-preview label{display:block;margin:12px 0 6px;font-weight:650}.bs-form-preview input,.bs-form-preview textarea{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:6px}.bs-form-preview button{margin-top:14px;padding:12px 20px;background:var(--brand);color:var(--on-brand);border:0;border-radius:6px;font-weight:700}footer p{margin:8px 0}.bs-skip{position:absolute;left:-9999px}.bs-skip:focus{position:fixed;left:10px;top:10px;background:#fff;color:#000;padding:10px;z-index:100}@media(max-width:720px){.bs-hero.has-image,.bs-image{grid-template-columns:1fr}header{align-items:flex-start;flex-direction:column}nav{gap:12px}.bs-section{padding:36px 20px}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}\n`+premiumProductionCss(p);
}
function renderPage(p:ProductionPlan,page:ProductionPlan["pages"][number],outputMode:"preview"|"wordpress"="wordpress"){
 const cta=(text:string)=>'<a class="bs-button" href="mailto:'+esc(p.email)+'">'+esc(text)+'</a>';
 return page.sections.map((s,index)=>{
  const tag=index===0?"h1":"h2";
  const variant=s.layout?" bs-v-"+esc(s.layout):"";
  const heading="<"+tag+">"+esc(s.title)+"</"+tag+">";
  if(s.kind==="hero")return '<section class="bs-section bs-hero'+variant+(s.image?" has-image":"")+'"><div>'+heading+paragraphs(s.body)+cta(s.cta)+'</div>'+(s.image?'<img src="'+esc(s.image)+'" alt="'+esc(s.alt)+'" fetchpriority="high">':'')+'</section>';
  if(s.kind==="cards")return '<section class="bs-section bs-cards'+variant+'">'+heading+'<div class="bs-grid">'+s.items.map(i=>'<article class="bs-card"><h3>'+esc(i.title)+'</h3>'+paragraphs(i.body)+'</article>').join("")+'</div></section>';
  if(s.kind==="faq")return '<section class="bs-section bs-faq'+variant+'">'+heading+s.items.map(i=>'<details><summary>'+esc(i.title)+'</summary>'+paragraphs(i.body)+'</details>').join("")+'</section>';
  if(s.kind==="image")return '<section class="bs-section bs-image'+variant+'"><div>'+heading+paragraphs(s.body)+'</div><img loading="lazy" src="'+esc(s.image)+'" alt="'+esc(s.alt)+'"></section>';
  if(s.kind==="contact"){
   const useGrowthForm=p.contactMode==="growth_core_form"&&page.slug==="contact";
   const contactAction=useGrowthForm
    ? outputMode==="wordpress"
     ? '<div class="bs-growth-core-form">[bennie_growth_form form_id="contact"]</div>'
     : '<div class="bs-form-preview" aria-label="Lead capture form preview"><strong>Enquiry form preview</strong><label>Your name</label><input type="text" disabled placeholder="Your name"><label>Email address</label><input type="email" disabled placeholder="you@example.com"><label>How can we help?</label><textarea rows="3" disabled placeholder="Tell us about your requirements"></textarea><button type="button" disabled>'+esc(s.cta)+'</button><p>Powered by Bennie Growth Core after plugin installation and verification.</p></div>'
    : p.contactMode==="growth_core_form"
     ? '<a class="bs-button" href="/contact/">'+esc(s.cta)+'</a>'
     : cta(s.cta);
   return '<section class="bs-section bs-contact'+variant+'">'+heading+paragraphs(s.body)+contactAction+(p.phone?'<p><a href="tel:'+esc(p.phone.replace(/[^+0-9]/g,""))+'">'+esc(p.phone)+'</a></p>':'')+'</section>';
  }
  return '<section class="bs-section'+variant+'">'+heading+paragraphs(s.body)+'</section>';
 }).join("\n");
}
export function previewProductionPages(plan:ProductionPlan){
 const p=ProductionPlanSchema.parse(plan),css=productionCss(p);
 return p.pages.map(page=>({slug:page.slug,title:page.title,html:'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src https:; base-uri \'none\'; form-action \'none\'"><title>'+esc(page.title)+' · '+esc(p.brand)+'</title><style>'+css+'</style></head><body><header><strong>'+(p.logo?'<img class="bs-logo" src="'+esc(p.logo)+'" alt="'+esc(p.brand)+'">':esc(p.brand))+'</strong><nav aria-label="Navigation">'+p.pages.map(x=>'<span>'+esc(x.title)+'</span>').join("")+'</nav></header><main>'+renderPage(p,page,"preview")+'</main><footer><p>'+esc(p.brand)+'</p></footer></body></html>'}));
}
// Deterministic, uncompressed ZIP with fixed DOS date and CRC32. File paths
// are generated by the server, never supplied by customer or model.
function crc32(b:Buffer){let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
export function makeProductionZip(files:Record<string,string>){
 const locals:Buffer[]=[],centrals:Buffer[]=[];let offset=0;
 for(const [path,content] of Object.entries(files).sort(([a],[b])=>a.localeCompare(b,"en"))){
  if(!/^[a-z0-9_-]+\/[a-z0-9_.-]+$/.test(path)||path.includes(".."))throw Error("Invalid generated ZIP path");
  const name=Buffer.from(path),bytes=Buffer.from(content),crc=crc32(bytes);
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(33,12);l.writeUInt32LE(crc,14);l.writeUInt32LE(bytes.length,18);l.writeUInt32LE(bytes.length,22);l.writeUInt16LE(name.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(33,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(bytes.length,20);c.writeUInt32LE(bytes.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);
  locals.push(l,name,bytes);centrals.push(c,name);offset+=l.length+name.length+bytes.length;
 }
 const cd=Buffer.concat(centrals),e=Buffer.alloc(22),n=Object.keys(files).length;e.writeUInt32LE(0x06054b50);e.writeUInt16LE(n,8);e.writeUInt16LE(n,10);e.writeUInt32LE(cd.length,12);e.writeUInt32LE(offset,16);
 const zip=Buffer.concat([...locals,cd,e]);if(zip.length>MAX_WORDPRESS_THEME_BYTES)throw Error("Generated theme exceeds connector limit");return zip;
}
const functionsPhp=`<?php
if (!defined('ABSPATH')) exit;
function bennie_native_setup(){add_theme_support('title-tag');add_theme_support('post-thumbnails');}
add_action('after_setup_theme','bennie_native_setup');
add_action('wp_enqueue_scripts',function(){wp_enqueue_style('bennie-native',get_stylesheet_uri(),[],wp_get_theme()->get('Version'));});
function bennie_native_manifest(){
 $data=json_decode(file_get_contents(get_stylesheet_directory().'/pages.json'),true);
 if(!is_array($data)||empty($data['pages']))throw new RuntimeException('Theme manifest unavailable');
 return $data;
}
function sitefoundry_seed_pages(){
 $data=bennie_native_manifest();$ids=[];
 foreach($data['pages'] as $page){
  $existing=get_page_by_path($page['slug'],OBJECT,'page');
  if($existing && get_post_meta($existing->ID,'_bennie_native_owner',true)!==$data['owner'])throw new RuntimeException('Existing unrelated page');
 }
 foreach($data['pages'] as $page){
  $existing=get_page_by_path($page['slug'],OBJECT,'page');
  $post=['post_type'=>'page','post_status'=>'publish','post_title'=>$page['title'],'post_name'=>$page['slug'],'post_content'=>$page['html']];
  if($existing)$post['ID']=$existing->ID;
  $id=wp_insert_post(wp_slash($post),true);
  if(is_wp_error($id)||!$id)throw new RuntimeException('Page seed failed');
  update_post_meta($id,'_bennie_native_owner',$data['owner']);update_post_meta($id,'_bennie_native_description',$page['description']);$ids[$page['slug']]=$id;
 }
 if(empty($ids['home']))throw new RuntimeException('Home missing');
 update_option('show_on_front','page');update_option('page_on_front',$ids['home']);
}
add_action('wp_head',function(){
 if(is_singular('page')){$description=get_post_meta(get_queried_object_id(),'_bennie_native_description',true);if($description)echo '<meta name="description" content="'.esc_attr($description).'">'.PHP_EOL;}
});
`;
const indexPhp=`<?php if(!defined('ABSPATH')) exit;$manifest=bennie_native_manifest();?><!doctype html><html <?php language_attributes(); ?>><head><meta charset="<?php bloginfo('charset'); ?>"><meta name="viewport" content="width=device-width, initial-scale=1"><?php wp_head(); ?></head><body <?php body_class(); ?>><?php wp_body_open(); ?><a class="bs-skip" href="#main">Skip to content</a><header><strong><a href="<?php echo esc_url(home_url('/')); ?>"><?php if(!empty($manifest['logo'])){echo '<img class="bs-logo" src="'.esc_url($manifest['logo']).'" alt="'.esc_attr($manifest['brand']).'">';}else{echo esc_html($manifest['brand']);} ?></a></strong><nav aria-label="Main navigation"><?php foreach($manifest['pages'] as $page){$entry=get_page_by_path($page['slug'],OBJECT,'page');if($entry){echo '<a href="'.esc_url(get_permalink($entry->ID)).'">'.esc_html($page['title']).'</a>';}} ?></nav></header><main id="main"><?php if(have_posts()){while(have_posts()){the_post();the_content();}}else{echo '<section class="bs-section"><h1>Page not found</h1><p><a href="'.esc_url(home_url('/')).'">Return home</a></p></section>';} ?></main><footer><p><?php echo esc_html($manifest['brand']); ?></p></footer><?php wp_footer(); ?></body></html>`;
export function buildProductionTheme(proposalId:string,revision:number,plan:ProductionPlan){
 if(!/^[a-f0-9-]{36}$/i.test(proposalId)||!Number.isSafeInteger(revision)||revision<1||revision>1000000)throw Error("Invalid build identity");
 const p=ProductionPlanSchema.parse(plan);const qa=assessProduction(p);if(qa.blockers.length)throw Error("Resolve automated QA blockers before packaging");
 if(p.pages.some(x=>["wp-admin","wp-json","feed","author","wp-login","xmlrpc","robots","sitemap"].includes(x.slug)))throw Error("Reserved WordPress slug");
 const slug="sitefoundry-"+proposalId.replaceAll("-","").toLowerCase();
 const files:Record<string,string>={};
 files[slug+"/style.css"]="/*\nTheme Name: Bennie Custom "+proposalId.slice(0,8)+"\nVersion: 1."+revision+"\nText Domain: "+slug+"\n*/\n"+productionCss(p);
 files[slug+"/functions.php"]=functionsPhp;files[slug+"/index.php"]=indexPhp;
 files[slug+"/pages.json"]=JSON.stringify({brand:p.brand,logo:p.logo,art:p.art,contactMode:p.contactMode,owner:proposalId,pages:p.pages.map(x=>({slug:x.slug,title:x.title,description:x.description,html:renderPage(p,x,"wordpress")}))});
 files[slug+"/readme.txt"]="Bennie Studio custom theme. Revision "+revision+". Install on a dedicated WordPress site. Seed pages with the approved connector. Configure agreed integrations, review all pages and assets, then obtain launch approval. No customer credentials included.";
 const zip=makeProductionZip(files);
 return {slug,sha256:createHash("sha256").update(zip).digest("hex"),zipBase64:zip.toString("base64"),previews:previewProductionPages(p),qa};
}
