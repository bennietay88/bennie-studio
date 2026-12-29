import {premiumProductionCss} from "./premiumProductionCss.js";
import {createHash} from "node:crypto";
import {ProductionPlanSchema,assessProduction,type ProductionPlan} from "../src/lib/customProductionPlan.js";
import {MAX_WORDPRESS_THEME_BYTES} from "../src/lib/wordpressDelivery.js";
const esc=(s:unknown)=>String(s??"").replace(/[&<>"'\[\]]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;","[":"&#91;","]":"&#93;"}[c]!));
const paragraphs=(s:string)=>s.split(/\n+/).map(x=>"<p>"+esc(x)+"</p>").join("");
function contrast(hex:string){const [r,g,b]=[1,3,5].map(i=>{const x=parseInt(hex.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b>.179?"#111111":"#ffffff";}
export function productionCss(p:ProductionPlan){
 const serif=p.style==="editorial"?"Georgia,serif":"system-ui,-apple-system,sans-serif";
 return `:root{--brand:${p.primary};--accent:${p.accent};--on-brand:${contrast(p.primary)};--on-accent:${contrast(p.accent)};--ink:#17212c;--paper:#fff;--surface:#f4f6f8;--radius:${p.style==="modern"?"18px":p.style==="minimal"?"4px":"0px"}}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.65 system-ui,-apple-system,sans-serif}a{color:inherit}a:focus-visible,summary:focus-visible{outline:3px solid currentColor;outline-offset:4px}header,footer{padding:24px max(6vw,20px);background:var(--surface)}header{display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:center}header strong{font-size:22px}nav{display:flex;flex-wrap:wrap;gap:18px}nav a{text-decoration:none;font-weight:600}nav a:hover{text-decoration:underline}main{max-width:1440px;margin:auto}.bs-section{padding:clamp(38px,7vw,96px) max(6vw,20px)}.bs-section h1,.bs-section h2{font-family:${serif};line-height:1.14;letter-spacing:-.035em;margin:0 0 20px}.bs-section h1{font-size:clamp(38px,6vw,78px)}.bs-section h2{font-size:clamp(28px,4vw,48px)}.bs-section p{max-width:72ch;overflow-wrap:anywhere}.bs-hero{background:var(--brand);color:var(--on-brand);display:grid;grid-template-columns:minmax(0,1fr);gap:30px;align-items:center}.bs-hero.has-image,.bs-image{grid-template-columns:1.1fr 1fr;display:grid;gap:36px;align-items:center}.bs-hero img,.bs-image img{width:100%;height:auto;max-height:520px;object-fit:cover;border-radius:var(--radius)}.bs-button{display:inline-block;background:var(--accent);color:var(--on-accent);border:2px solid currentColor;border-radius:var(--radius);padding:13px 22px;font-weight:700;text-decoration:none;margin-top:12px}.bs-cards{background:var(--surface)}.bs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:18px}.bs-card{background:#fff;border:1px solid #d7dee6;border-radius:var(--radius);padding:25px}.bs-card h3{font-size:21px;margin:0 0 12px}.bs-faq details{border-bottom:1px solid #cfd7df;padding:15px 0}.bs-faq summary{cursor:pointer;font-weight:650}.bs-contact{background:var(--brand);color:var(--on-brand)}.bs-form-preview{max-width:680px;padding:24px;background:#fff;color:#17212c;border:1px solid #d7dee6;border-radius:var(--radius)}.bs-form-preview label{display:block;margin:12px 0 6px;font-weight:650}.bs-form-preview input,.bs-form-preview textarea{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:6px}.bs-form-preview button{margin-top:14px;padding:12px 20px;background:var(--brand);color:var(--on-brand);border:0;border-radius:6px;font-weight:700}footer p{margin:8px 0}.bs-skip{position:absolute;left:-9999px}.bs-skip:focus{position:fixed;left:10px;top:10px;background:#fff;color:#000;padding:10px;z-index:100}@media(max-width:720px){.bs-hero.has-image,.bs-image{grid-template-columns:1fr}header{align-items:flex-start;flex-direction:column}nav{gap:12px}.bs-section{padding:36px 20px}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}\n`+premiumProductionCss(p)+`.wp-block-button__link{display:inline-block;background:var(--accent);color:var(--on-accent);border:2px solid currentColor;border-radius:var(--radius);padding:13px 22px;font-weight:700;text-decoration:none;margin-top:12px}.wp-block-columns{gap:22px}.wp-block-group.bs-card{background:#fff;border:1px solid #d7dee6;border-radius:var(--radius);padding:25px}.bs-site-header{padding:24px max(6vw,20px);background:var(--surface);display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:center}.bs-site-header a{text-decoration:none;font-weight:650}.wp-block-navigation__container{display:flex;flex-wrap:wrap;gap:18px;list-style:none;margin:0;padding:0}.wp-block-navigation a{text-decoration:none;font-weight:600}.wp-block-navigation a:hover{text-decoration:underline}.wp-block-navigation__responsive-container{z-index:1000}.wp-block-site-title{margin:0;font-size:22px}.wp-block-site-title a{text-decoration:none}.bs-site-footer{padding:24px max(6vw,20px);background:var(--surface)}.bs-section .wp-block-heading{overflow-wrap:anywhere}.bs-section .wp-block-image img{width:100%;height:auto;max-height:520px;object-fit:cover;border-radius:var(--radius)}@media(max-width:720px){.bs-site-header{align-items:flex-start;flex-direction:column}.wp-block-navigation__container{gap:12px}.bs-section .wp-block-columns{display:block}.bs-section .wp-block-column{margin-bottom:18px}}`;
}

function wpBlock(name:string,html:string,attrs:Record<string,unknown>={}){
 const json=Object.keys(attrs).length?" "+JSON.stringify(attrs):"";
 return "<!-- wp:"+name+json+" -->"+html+"<!-- /wp:"+name+" -->";
}
function wpHeading(text:string,level:1|2|3){
 return wpBlock("heading",'<h'+level+' class="wp-block-heading">'+esc(text)+'</h'+level+'>',{level});
}
function wpParagraphs(value:string){
 return value.split(/\n+/).map(x=>x.trim()).filter(Boolean).map(x=>wpBlock("paragraph","<p>"+esc(x)+"</p>")).join("\n");
}
function wpGroup(className:string,inner:string,tagName="section"){
 return wpBlock("group",'<'+tagName+' class="wp-block-group '+className+'">'+inner+"</"+tagName+">",{tagName,className,layout:{type:"constrained"}});
}
function wpButton(text:string,href:string){
 const safeHref=esc(href);
 const inner='<div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="'+safeHref+'">'+esc(text)+'</a></div>';
 return wpBlock("buttons",'<div class="wp-block-buttons">'+wpBlock("button",inner,{url:href})+"</div>");
}
function wpImage(src:string,alt:string,loading="lazy"){
 const inner='<figure class="wp-block-image size-large"><img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="'+loading+'"></figure>';
 return wpBlock("image",inner,{sizeSlug:"large",linkDestination:"none"});
}
function wpColumn(inner:string){
 return wpBlock("column",'<div class="wp-block-column">'+inner+"</div>");
}
function wpColumns(columns:string[],className=""){
 const cls=className?" "+className:"";
 return wpBlock("columns",'<div class="wp-block-columns'+cls+'">'+columns.map(wpColumn).join("")+"</div>",{className});
}
function renderWordPressPage(p:ProductionPlan,page:ProductionPlan["pages"][number]){
 return page.sections.map((section,index)=>{
  const variant=section.layout?" bs-v-"+esc(section.layout):"";
  const level=(index===0?1:2) as 1|2|3;
  const heading=wpHeading(section.title,level);
  if(section.kind==="hero"){
   const copy=heading+wpParagraphs(section.body)+wpButton(section.cta,"mailto:"+p.email);
   const inner=section.image
    ?wpColumns([copy,wpImage(section.image,section.alt,"eager")],"bs-hero-columns")
    :copy;
   return wpGroup("bs-section bs-hero"+variant+(section.image?" has-image":""),inner);
  }
  if(section.kind==="cards"){
   const cards=section.items.map(item=>wpGroup("bs-card",wpHeading(item.title,3)+wpParagraphs(item.body),"article"));
   return wpGroup("bs-section bs-cards"+variant,heading+wpColumns(cards,"bs-grid"));
  }
  if(section.kind==="faq"){
   const entries=section.items.map(item=>wpGroup("bs-faq-item",wpHeading(item.title,3)+wpParagraphs(item.body),"article"));
   return wpGroup("bs-section bs-faq"+variant,heading+entries.join("\n"));
  }
  if(section.kind==="image"){
   return wpGroup("bs-section bs-image"+variant,wpColumns([wpHeading(section.title,level)+wpParagraphs(section.body),wpImage(section.image,section.alt)]));
  }
  if(section.kind==="contact"){
   const useGrowthForm=p.contactMode==="growth_core_form"&&page.slug==="contact";
   const contactAction=useGrowthForm
    ?wpBlock("shortcode",'<div class="wp-block-shortcode">[bennie_growth_form form_id="contact"]</div>')
    :p.contactMode==="growth_core_form"
     ?wpButton(section.cta,"/contact/")
     :wpButton(section.cta,"mailto:"+p.email);
   const phone=p.phone
    ?wpBlock("paragraph",'<p><a href="tel:'+esc(p.phone.replace(/[^+0-9]/g,""))+'">'+esc(p.phone)+'</a></p>')
    :"";
   return wpGroup("bs-section bs-contact"+variant,heading+wpParagraphs(section.body)+contactAction+phone);
  }
  return wpGroup("bs-section"+variant,heading+wpParagraphs(section.body));
 }).join("\n");
}

function renderPage(p:ProductionPlan,page:ProductionPlan["pages"][number],outputMode:"preview"|"wordpress"="wordpress"){
 if(outputMode==="wordpress")return renderWordPressPage(p,page);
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
     ? '<div class="bs-form-preview" aria-label="Lead capture form preview"><strong>Enquiry form preview</strong><label>Your name</label><input type="text" disabled placeholder="Your name"><label>Email address</label><input type="email" disabled placeholder="you@example.com"><label>How can we help?</label><textarea rows="3" disabled placeholder="Tell us about your requirements"></textarea><button type="button" disabled>'+esc(s.cta)+'</button><p>Powered by Bennie Growth Core after plugin installation and verification.</p></div>'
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
  const segments=path.split("/");
  if(!/^[a-z0-9_-]+$/.test(segments[0])||segments.length<2||segments.some(segment=>!segment||segment==="."||segment===".."||!/^[A-Za-z0-9_.-]+$/.test(segment)))throw Error("Invalid generated ZIP path");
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
function bennie_native_setup(){add_theme_support('title-tag');add_theme_support('post-thumbnails');add_theme_support('custom-logo');add_theme_support('align-wide');add_theme_support('wp-block-styles');add_theme_support('responsive-embeds');add_theme_support('editor-styles');add_editor_style('editor-style.css');}
add_action('after_setup_theme','bennie_native_setup');
add_action('init',function(){if(function_exists('register_block_pattern_category'))register_block_pattern_category('bennie-growth',['label'=>__('Bennie Growth','bennie-growth')]);});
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
 $currentTitle=trim((string)get_option('blogname'));
 if(!$currentTitle||in_array($currentTitle,['WordPress','My WordPress'],true))update_option('blogname',$data['brand']);
 update_option('show_on_front','page');update_option('page_on_front',$ids['home']);
}
add_action('wp_head',function(){
 if(is_singular('page')){$description=get_post_meta(get_queried_object_id(),'_bennie_native_description',true);if($description)echo '<meta name="description" content="'.esc_attr($description).'">'.PHP_EOL;}
});
`;

function growthThemeJson(p:ProductionPlan){
 return JSON.stringify({
  "$schema":"https://schemas.wp.org/wp/6.6/theme.json",
  version:3,
  settings:{
   appearanceTools:true,
   useRootPaddingAwareAlignments:true,
   layout:{contentSize:"760px",wideSize:"1280px"},
   color:{custom:false,customDuotone:false,customGradient:false,defaultPalette:false,palette:[
    {slug:"brand",name:"Brand",color:p.primary},
    {slug:"accent",name:"Accent",color:p.accent},
    {slug:"on-brand",name:"On brand",color:contrast(p.primary)},
    {slug:"on-accent",name:"On accent",color:contrast(p.accent)},
    {slug:"ink",name:"Ink",color:"#17212c"},
    {slug:"surface",name:"Surface",color:"#f4f6f8"},
    {slug:"white",name:"White",color:"#ffffff"}
   ]},
   typography:{
    customFontSize:false,
    dropCap:false,
    fontFamilies:[{fontFamily:"system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",name:"System",slug:"system"},{fontFamily:"Georgia, 'Times New Roman', serif",name:"Editorial serif",slug:"editorial"}],
    fontSizes:[{slug:"small",name:"Small",size:"0.875rem"},{slug:"medium",name:"Medium",size:"1rem"},{slug:"large",name:"Large",size:"1.5rem"},{slug:"x-large",name:"Extra large",size:"clamp(2rem, 4vw, 3rem)"}]
   },
   spacing:{units:["px","em","rem","%","vw"],spacingSizes:[{slug:"small",name:"Small",size:"0.75rem"},{slug:"medium",name:"Medium",size:"1.5rem"},{slug:"large",name:"Large",size:"3rem"}]},
   blocks:{"core/button":{border:{radius:"4px"}}, "core/heading":{typography:{fontWeight:"650"}}}
  },
  styles:{
   color:{background:"#ffffff",text:"#17212c"},
   typography:{fontFamily:"var(--wp--preset--font-family--system)",fontSize:"16px",lineHeight:"1.65"},
   elements:{heading:{typography:{fontFamily:p.style==="editorial"?"var(--wp--preset--font-family--editorial)":"var(--wp--preset--font-family--system)",lineHeight:"1.14"}}}
  },
  templateParts:[{name:"header",title:"Header",area:"header"},{name:"footer",title:"Footer",area:"footer"}]
 },null,2);
}
function blockSiteHeader(p:ProductionPlan){
 const brand=p.logo
  ?wpBlock("image",'<figure class="wp-block-image size-large"><img src="'+esc(p.logo)+'" alt="'+esc(p.brand)+'"></figure>',{sizeSlug:"large",linkDestination:"none"})
   +'<!-- wp:site-title {"level":0} /-->'
  :'<!-- wp:site-title {"level":0} /-->';
 const navigationLinks=p.pages.map(page=>{const url=page.slug==="home"?"/":"/"+page.slug+"/";const attrs=JSON.stringify({label:page.title,url,kind:"custom",type:"custom"});return "<!-- wp:navigation-link "+attrs+" --><li class=\"wp-block-navigation-item wp-block-navigation-link\"><a class=\"wp-block-navigation-item__content\" href=\""+esc(url)+"\"><span class=\"wp-block-navigation-item__label\">"+esc(page.title)+"</span></a></li><!-- /wp:navigation-link -->";}).join("\n");
 const navigation='<!-- wp:navigation {"overlayMenu":"mobile","ariaLabel":"Main navigation","layout":{"type":"flex","justifyContent":"right"}} -->'+navigationLinks+'<!-- /wp:navigation -->';
 return wpBlock("group",'<header class="wp-block-group bs-site-header">'+brand+navigation+'</header>',{tagName:"header",className:"bs-site-header",layout:{type:"flex",justifyContent:"space-between",flexWrap:"wrap"}});
}
function blockSiteFooter(p:ProductionPlan){
 return wpBlock("group",'<footer class="wp-block-group bs-site-footer">'+wpBlock("paragraph",'<p>'+esc(p.brand)+'</p>')+'</footer>',{tagName:"footer",className:"bs-site-footer",layout:{type:"constrained"}});
}
function blockMain(inner:string){
 return wpBlock("group",'<main id="main" class="wp-block-group bs-site-main">'+inner+'</main>',{tagName:"main",className:"bs-site-main",anchor:"main",layout:{type:"constrained"}});
}
function blockTemplate(kind:"front-page"|"page"|"index"|"404"){
 const skip='<!-- wp:html --><a class="bs-skip" href="#main">Skip to content</a><!-- /wp:html -->';
 const header='<!-- wp:template-part {"slug":"header","tagName":"header","area":"header"} /-->';
 const footer='<!-- wp:template-part {"slug":"footer","tagName":"footer","area":"footer"} /-->';
 if(kind==="404"){
  const content=wpGroup("bs-section bs-not-found",wpHeading("Page not found",1)+wpParagraphs("The page may have moved or is no longer available.")+wpButton("Return home","/"));
  return skip+header+blockMain(content)+footer;
 }
 if(kind==="index"){
  const loop='<!-- wp:query {"query":{"perPage":10,"pages":0,"offset":0,"postType":"post","order":"desc","orderBy":"date","inherit":true},"layout":{"type":"default"}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-title {"isLink":true} /--><!-- wp:post-excerpt /--><!-- /wp:post-template --><!-- wp:query-no-results --><!-- wp:paragraph --><p>No posts found.</p><!-- /wp:paragraph --><!-- /wp:query-no-results --></div><!-- /wp:query -->';
  return skip+header+blockMain(loop)+footer;
 }
 return skip+header+blockMain('<!-- wp:post-content {"layout":{"type":"constrained"}} /-->')+footer;
}
const editorStyle=(p:ProductionPlan)=>productionCss(p)+".editor-styles-wrapper{font-family:system-ui,-apple-system,sans-serif;color:#17212c}.editor-styles-wrapper .bs-section{margin-block:18px}";
function growthPatterns(slug:string){
 const header=(title:string,patternSlug:string,description:string)=>`<?php
/**
 * Title: ${title}
 * Slug: ${slug}/${patternSlug}
 * Categories: bennie-growth
 * Description: ${description}
 */
?>`;
 return {
  hero:header("Bennie Growth — Hero","hero","An editable introduction with a clear next step.")+`
<!-- wp:group {"tagName":"section","className":"bs-section bs-hero","layout":{"type":"constrained"}} -->
<section class="wp-block-group bs-section bs-hero"><!-- wp:heading {"level":1} --><h1 class="wp-block-heading">Add your headline</h1><!-- /wp:heading --><!-- wp:paragraph --><p>Explain who you help and what visitors can do next.</p><!-- /wp:paragraph --><!-- wp:buttons --><div class="wp-block-buttons"><!-- wp:button {"url":"/contact/"} --><div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="/contact/">Contact us</a></div><!-- /wp:button --></div><!-- /wp:buttons --></section>
<!-- /wp:group -->
`,
  services:header("Bennie Growth — Service cards","services","A reusable grid for accurately described services.")+`
<!-- wp:group {"tagName":"section","className":"bs-section bs-cards","layout":{"type":"constrained"}} -->
<section class="wp-block-group bs-section bs-cards"><!-- wp:heading {"level":2} --><h2 class="wp-block-heading">Our services</h2><!-- /wp:heading --><!-- wp:columns {"className":"bs-grid"} --><div class="wp-block-columns bs-grid"><!-- wp:column --><div class="wp-block-column"><!-- wp:group {"tagName":"article","className":"bs-card","layout":{"type":"constrained"}} --><article class="wp-block-group bs-card"><!-- wp:heading {"level":3} --><h3 class="wp-block-heading">Service title</h3><!-- /wp:heading --><!-- wp:paragraph --><p>Describe this service using verified details.</p><!-- /wp:paragraph --></article><!-- /wp:group --></div><!-- /wp:column --><!-- wp:column --><div class="wp-block-column"><!-- wp:group {"tagName":"article","className":"bs-card","layout":{"type":"constrained"}} --><article class="wp-block-group bs-card"><!-- wp:heading {"level":3} --><h3 class="wp-block-heading">Service title</h3><!-- /wp:heading --><!-- wp:paragraph --><p>Describe this service using verified details.</p><!-- /wp:paragraph --></article><!-- /wp:group --></div><!-- /wp:column --></div><!-- /wp:columns --></section>
<!-- /wp:group -->
`,
  faq:header("Bennie Growth — FAQ","faq","Editable question and answer pairs.")+`
<!-- wp:group {"tagName":"section","className":"bs-section bs-faq","layout":{"type":"constrained"}} -->
<section class="wp-block-group bs-section bs-faq"><!-- wp:heading {"level":2} --><h2 class="wp-block-heading">Frequently asked questions</h2><!-- /wp:heading --><!-- wp:group {"tagName":"article","className":"bs-faq-item","layout":{"type":"constrained"}} --><article class="wp-block-group bs-faq-item"><!-- wp:heading {"level":3} --><h3 class="wp-block-heading">Add a common customer question</h3><!-- /wp:heading --><!-- wp:paragraph --><p>Write an accurate answer based on your actual service and policies.</p><!-- /wp:paragraph --></article><!-- /wp:group --></section>
<!-- /wp:group -->
`
 };
}


type ElementorNode={
 id:string;elType:"container"|"widget";isInner:boolean;
 settings:Record<string,unknown>;elements:ElementorNode[];widgetType?:string;
};
const elementorId=(key:string)=>createHash("sha256").update(key).digest("hex").slice(0,8);
function elementorWidget(seed:string,widgetType:string,settings:Record<string,unknown>):ElementorNode{
 return {id:elementorId(seed),elType:"widget",widgetType,isInner:false,settings,elements:[]};
}
function elementorContainer(seed:string,children:ElementorNode[],settings:Record<string,unknown>={}):ElementorNode{
 return {id:elementorId(seed),elType:"container",isInner:false,settings:{content_width:"full",html_tag:"section",flex_direction:"column",padding:{unit:"px",top:"44",right:"24",bottom:"44",left:"24",isLinked:false},...settings},elements:children};
}
function elementorHeading(seed:string,title:string,level:"h1"|"h2"|"h3",color?:string){
 return elementorWidget(seed,"heading",{title,header_size:level,align:"left",...(color?{title_color:color}:{})});
}
function elementorText(seed:string,value:string,color?:string){
 const html=value.split(/\n+/).map(line=>line.trim()).filter(Boolean).map(line=>"<p>"+esc(line)+"</p>").join("");
 return elementorWidget(seed,"text-editor",{editor:html,...(color?{text_color:color}:{})});
}
function elementorButton(seed:string,label:string,url:string){
 return elementorWidget(seed,"button",{text:label,link:{url,is_external:false,nofollow:false},align:"left",size:"md"});
}
function elementorImage(seed:string,url:string,alt:string){
 return elementorWidget(seed,"image",{image:{url,id:0},image_size:"full",image_alt:alt});
}
function elementorSectionContent(proposalId:string,revision:number,p:ProductionPlan,page:ProductionPlan["pages"][number]):ElementorNode[]{
 const prefix=proposalId+":"+revision+":"+page.slug;
 return page.sections.map((section,index)=>{
  const key=prefix+":section:"+index;
  const headingLevel=index===0?"h1":"h2";
  if(section.kind==="hero"){
   const copy=[elementorHeading(key+":heading",section.title,"h1",contrast(p.primary)),elementorText(key+":body",section.body,contrast(p.primary)),elementorButton(key+":cta",section.cta,"mailto:"+p.email)];
   const columns=[elementorContainer(key+":copy",copy,{width:{unit:"%",size:section.image?58:100,sizes:[]},flex_direction:"column"})];
   if(section.image)columns.push(elementorContainer(key+":image",[elementorImage(key+":image-widget",section.image,section.alt||"")],{width:{unit:"%",size:42,sizes:[]}}));
   return elementorContainer(key,columns,{html_tag:"section",flex_direction:"row",flex_wrap:"wrap",align_items:"center",background_background:"classic",background_color:p.primary});
  }
  if(section.kind==="cards"){
   const cards=section.items.map((item,itemIndex)=>elementorContainer(key+":card:"+itemIndex,[
    elementorHeading(key+":card-title:"+itemIndex,item.title,"h3"),
    elementorText(key+":card-body:"+itemIndex,item.body)
   ],{width:{unit:"%",size:31,sizes:[]},background_background:"classic",background_color:"#ffffff",border_border:"solid",border_width:{unit:"px",top:"1",right:"1",bottom:"1",left:"1",isLinked:true},border_color:"#d7dee6"}));
   return elementorContainer(key,[elementorHeading(key+":heading",section.title,headingLevel),elementorContainer(key+":cards",cards,{flex_direction:"row",flex_wrap:"wrap",background_background:"classic",background_color:"#f4f6f8"})],{html_tag:"section",background_background:"classic",background_color:"#f4f6f8"});
  }
  if(section.kind==="faq"){
   const items=section.items.flatMap((item,itemIndex)=>[
    elementorHeading(key+":question:"+itemIndex,item.title,"h3"),
    elementorText(key+":answer:"+itemIndex,item.body)
   ]);
   return elementorContainer(key,[elementorHeading(key+":heading",section.title,headingLevel),...items],{html_tag:"section"});
  }
  if(section.kind==="image"){
   return elementorContainer(key,[
    elementorContainer(key+":copy",[elementorHeading(key+":heading",section.title,headingLevel),elementorText(key+":body",section.body)],{width:{unit:"%",size:58,sizes:[]}}),
    elementorContainer(key+":image",[elementorImage(key+":image-widget",section.image,section.alt)],{width:{unit:"%",size:42,sizes:[]}})
   ],{html_tag:"section",flex_direction:"row",flex_wrap:"wrap",align_items:"center"});
  }
  if(section.kind==="contact"){
   const useGrowthForm=p.contactMode==="growth_core_form"&&page.slug==="contact";
   const action=useGrowthForm
    ?elementorWidget(key+":growth-form","shortcode",{shortcode:'[bennie_growth_form form_id="contact"]'})
    :elementorButton(key+":cta",section.cta,"mailto:"+p.email);
   const phoneWidget=p.phone?elementorText(key+":phone","Call "+p.phone,contrast(p.primary)):null;
   return elementorContainer(key,[elementorHeading(key+":heading",section.title,headingLevel,contrast(p.primary)),elementorText(key+":body",section.body,contrast(p.primary)),action,...(phoneWidget?[phoneWidget]:[])],{html_tag:"section",background_background:"classic",background_color:p.primary});
  }
  return elementorContainer(key,[elementorHeading(key+":heading",section.title,headingLevel),elementorText(key+":body",section.body)],{html_tag:"section"});
 });
}
function elementorTemplate(title:string,type:"page"|"header"|"footer",content:ElementorNode[],settings:Record<string,unknown>|unknown[]=[]){
 return {title,type,version:"0.4",page_settings:settings,content};
}


const elementorThemeFunctionsPhp=`<?php
if (!defined('ABSPATH')) exit;
function sitefoundry_elementor_theme_setup(){
 add_theme_support('title-tag');add_theme_support('post-thumbnails');add_theme_support('custom-logo');add_theme_support('elementor');
 register_nav_menus(['primary'=>'Primary Navigation']);
}
add_action('after_setup_theme','sitefoundry_elementor_theme_setup');
function sitefoundry_register_elementor_locations($manager){
 if(!is_object($manager))return;
 foreach(['header','footer','single','archive'] as $location){if(method_exists($manager,'register_location'))$manager->register_location($location);}
}
add_action('elementor/theme/register_locations','sitefoundry_register_elementor_locations');
function sitefoundry_manifest(){
 $data=json_decode(file_get_contents(get_stylesheet_directory().'/pages.json'),true);
 if(!is_array($data)||empty($data['pages']))throw new RuntimeException('Theme manifest unavailable');
 return $data;
}
function sitefoundry_elementor_builder_health(){
 $data=sitefoundry_manifest();
 $core=class_exists('Elementor\\\\Plugin');$pro=defined('ELEMENTOR_PRO_VERSION');
 $edited=0;foreach($data['pages'] as $page){$id=get_page_by_path($page['slug'],OBJECT,'page');if($id&&get_post_meta($id->ID,'_elementor_edit_mode',true)==='builder')$edited++;}
 return ['mode'=>$data['builderMode']??'gutenberg','elementorCoreActive'=>$core,'elementorProActive'=>$pro,'elementorLicenseStatus'=>'not_assessed','elementorThemeBuilderTemplates'=>'not_imported','elementorPagesSeeded'=>$edited];
}
function sitefoundry_seed_pages(){
 $data=sitefoundry_manifest();
 if(($data['builderMode']??'gutenberg')==='elementor_pro'&&(!class_exists('Elementor\\Plugin')||!defined('ELEMENTOR_PRO_VERSION')))throw new RuntimeException('Elementor Core and Elementor Pro must both be installed and active before seeding this site.');
 $ids=[];
 foreach($data['pages'] as $page){
  $existing=get_page_by_path($page['slug'],OBJECT,'page');
  if($existing&&get_post_meta($existing->ID,'_bennie_native_owner',true)!==$data['owner'])throw new RuntimeException('Existing unrelated page');
 }
 foreach($data['pages'] as $page){
  $existing=get_page_by_path($page['slug'],OBJECT,'page');
  $post=['post_type'=>'page','post_status'=>'publish','post_title'=>$page['title'],'post_name'=>$page['slug'],'post_content'=>(($data['builderMode']??'gutenberg')==='elementor_pro'?'':$page['html'])];
  if($existing)$post['ID']=$existing->ID;
  $id=wp_insert_post(wp_slash($post),true);
  if(is_wp_error($id)||!$id)throw new RuntimeException('Page seed failed');
  update_post_meta($id,'_bennie_native_owner',$data['owner']);
  update_post_meta($id,'_bennie_native_description',$page['description']);
  if(($data['builderMode']??'gutenberg')==='elementor_pro'){
   if(empty($page['elementorContent'])||!is_array($page['elementorContent']))throw new RuntimeException('Elementor page data missing');
   update_post_meta($id,'_elementor_data',wp_slash(wp_json_encode($page['elementorContent'])));
   update_post_meta($id,'_elementor_edit_mode','builder');
   update_post_meta($id,'_elementor_version',defined('ELEMENTOR_VERSION')?ELEMENTOR_VERSION:'');
   update_post_meta($id,'_elementor_page_settings',wp_slash(wp_json_encode(['template'=>'elementor_full_width','content_wrapper_html_tag'=>'main'])));
  }
  $ids[$page['slug']]=$id;
 }
 if(empty($ids['home']))throw new RuntimeException('Home missing');
 $currentTitle=trim((string)get_option('blogname'));
 if(!$currentTitle||in_array($currentTitle,['WordPress','My WordPress'],true))update_option('blogname',$data['brand']);
 $menu=wp_get_nav_menu_object('Primary Navigation');
 $menuId=$menu?(int)$menu->term_id:wp_create_nav_menu('Primary Navigation');
 if(is_wp_error($menuId)||!$menuId)throw new RuntimeException('Primary menu creation failed');
 $existing=wp_get_nav_menu_items($menuId);$existingUrls=[];
 foreach($existing?:[] as $item)$existingUrls[(string)$item->url]=true;
 foreach($data['pages'] as $page){
  $url=get_permalink($ids[$page['slug']]);
  if($url&&!isset($existingUrls[$url])){
   $itemId=wp_update_nav_menu_item($menuId,0,['menu-item-title'=>$page['title'],'menu-item-url'=>$url,'menu-item-type'=>'custom','menu-item-status'=>'publish']);
   if(is_wp_error($itemId)||!$itemId)throw new RuntimeException('Primary menu item creation failed');
  }
 }
 $locations=get_theme_mod('nav_menu_locations',[]);$locations['primary']=(int)$menuId;set_theme_mod('nav_menu_locations',$locations);
 update_option('show_on_front','page');update_option('page_on_front',$ids['home']);
 update_option('sitefoundry_builder_mode','elementor_pro');
}
add_action('wp_head',function(){
 if(is_singular('page')){$description=get_post_meta(get_queried_object_id(),'_bennie_native_description',true);if($description)echo '<meta name="description" content="'.esc_attr($description).'">'.PHP_EOL;}
});
`;
const elementorHeaderPhp=`<?php if(!defined('ABSPATH'))exit;$manifest=sitefoundry_manifest();?><!doctype html><html <?php language_attributes(); ?>><head><meta charset="<?php bloginfo('charset'); ?>"><meta name="viewport" content="width=device-width, initial-scale=1"><?php wp_head(); ?></head><body <?php body_class(); ?>><?php wp_body_open(); ?><a class="bs-skip" href="#main">Skip to content</a><?php if(!function_exists('elementor_theme_do_location')||!elementor_theme_do_location('header')){?><header class="bs-site-header"><a class="bs-site-brand" href="<?php echo esc_url(home_url('/')); ?>"><?php if(!empty($manifest['logo'])){echo '<img class="bs-site-logo" src="'.esc_url($manifest['logo']).'" alt="'.esc_attr($manifest['brand']).'">';}elseif(has_custom_logo()){the_custom_logo();}else{echo esc_html($manifest['brand']);} ?></a><?php wp_nav_menu(['theme_location'=>'primary','container'=>false,'items_wrap'=>'<nav class="bs-primary-navigation" aria-label="Main navigation"><ul id="%1$s" class="%2$s">%3$s</ul></nav>','fallback_cb'=>false]); ?></header><?php } ?><main id="main">`;
const elementorFooterPhp=`<?php if(!defined('ABSPATH'))exit;?></main><?php if(!function_exists('elementor_theme_do_location')||!elementor_theme_do_location('footer')){?><footer class="bs-site-footer"><p><?php echo esc_html(get_bloginfo('name')); ?></p></footer><?php } ?><?php wp_footer(); ?></body></html>`;
const elementorPagePhp=`<?php if(!defined('ABSPATH'))exit;get_header();if(!function_exists('elementor_theme_do_location')||!elementor_theme_do_location('single')){if(have_posts()){while(have_posts()){the_post();the_content();}}}get_footer();`;
const elementorIndexPhp=`<?php if(!defined('ABSPATH'))exit;get_header();if(!function_exists('elementor_theme_do_location')||!elementor_theme_do_location('archive')){if(have_posts()){while(have_posts()){the_post();?><article <?php post_class(); ?>><h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2><?php the_excerpt(); ?></article><?php }}else{echo '<p>No posts found.</p>';}}get_footer();`;
const elementor404Php=`<?php if(!defined('ABSPATH'))exit;get_header();?><section class="bs-section"><h1>Page not found</h1><p>The requested page could not be found.</p><p><a href="<?php echo esc_url(home_url('/')); ?>">Return home</a></p></section><?php get_footer();`;
function buildElementorProductionTheme(proposalId:string,revision:number,p:ProductionPlan,qa:ReturnType<typeof assessProduction>){
 const slug="sitefoundry-"+proposalId.replaceAll("-","").toLowerCase();
 const files:Record<string,string>={};
 const css=productionCss(p)+".elementor-widget-heading .elementor-heading-title{color:var(--ink)}.elementor-widget-button .elementor-button{background:var(--accent);color:var(--on-accent);border-radius:var(--radius);font-weight:700}.bs-site-header{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:24px max(6vw,20px);background:var(--surface)}.bs-site-header .menu{display:flex;flex-wrap:wrap;gap:18px;list-style:none;margin:0;padding:0}.bs-site-header a{text-decoration:none;font-weight:650}.bs-site-logo{display:block;max-width:220px;max-height:72px;object-fit:contain}.bs-site-footer{padding:28px max(6vw,20px);background:var(--surface)}.bs-skip{position:absolute;left:-9999px}.bs-skip:focus{position:fixed;left:10px;top:10px;background:#fff;color:#000;padding:10px;z-index:100}";
 files[slug+"/style.css"]="/*\nTheme Name: Bennie Elementor Compatible\nDescription: Bennie Studio classic theme with Elementor Pro Theme Builder locations.\nVersion: 1."+revision+"\nText Domain: "+slug+"\n*/\n"+css;
 files[slug+"/functions.php"]=elementorThemeFunctionsPhp;
 files[slug+"/header.php"]=elementorHeaderPhp;
 files[slug+"/footer.php"]=elementorFooterPhp;
 files[slug+"/page.php"]=elementorPagePhp;
 files[slug+"/index.php"]=elementorIndexPhp;
 files[slug+"/404.php"]=elementor404Php;
 files[slug+"/pages.json"]=JSON.stringify({builderMode:"elementor_pro",brand:p.brand,logo:p.logo||null,owner:proposalId,pages:p.pages.map(page=>({slug:page.slug,title:page.title,description:page.description,html:renderPage(p,page,"preview"),elementorContent:elementorSectionContent(proposalId,revision,p,page)}))});
 for(const page of p.pages){
  const content=elementorSectionContent(proposalId,revision,p,page);
  files[slug+"/elementor/pages/"+page.slug+".json"]=JSON.stringify(elementorTemplate(p.brand+" — "+page.title,"page",content,{template:"elementor_full_width",content_wrapper_html_tag:"main"}),null,2);
 }
 const headerBrand=p.logo
  ?elementorImage(proposalId+":header-logo",p.logo,p.brand)
  :elementorHeading(proposalId+":header-brand",p.brand,"h2");
 const headerContent=[elementorContainer(proposalId+":header",[
  headerBrand,
  elementorWidget(proposalId+":header-navigation","nav-menu",{menu:"primary-navigation",layout:"horizontal",align:"right",pointer:"underline"})
 ],{html_tag:"header",flex_direction:"row",align_items:"center"})];
 const footerContent=[elementorContainer(proposalId+":footer",[elementorText(proposalId+":footer-brand",p.brand)],{html_tag:"footer"})];
 files[slug+"/elementor/templates/header.json"]=JSON.stringify(elementorTemplate(p.brand+" — Header","header",headerContent,{content_wrapper_html_tag:"header",background_background:"classic",background_color:p.primary}),null,2);
 files[slug+"/elementor/templates/footer.json"]=JSON.stringify(elementorTemplate(p.brand+" — Footer","footer",footerContent,{content_wrapper_html_tag:"footer",background_background:"classic",background_color:"#f4f6f8"}),null,2);
 files[slug+"/elementor/README.txt"]="Elementor Pro delivery option.\n\n1. Install and activate Elementor Core first, then install and activate Elementor Pro.\n2. Connect the customer's own Elementor subscription or a separately authorised agency subscription. Bennie Studio does not bundle, resell, or include Elementor Pro plugin files or licence credentials.\n3. The approved pages are seeded directly as Elementor editable page data. JSON files under elementor/pages/ are retained as re-importable page templates.\n4. Import elementor/templates/header.json and footer.json, then open Elementor > Theme Builder and assign each to Entire Site. Review the navigation menu and mobile breakpoints.\n5. Confirm the Pro licence is connected on the final customer domain and test all pages before launch. Theme Builder display conditions are an owner/operator action and are not silently enabled by the theme.\n";
 files[slug+"/readme.txt"]="Bennie Studio Elementor-compatible website theme. Elementor Core and Elementor Pro are separate customer/agency-managed plugins. This package contains theme source and Elementor JSON layout data; no plugin ZIP, licence key or account credentials are included. See elementor/README.txt for setup and Theme Builder instructions.";
 const zip=makeProductionZip(files);
 const elementorQa={...qa,warnings:[...qa.warnings,"The static Studio preview does not run the Elementor renderer. Verify the actual pages on the destination with Elementor Core and Pro active, connect the customer's authorised Pro subscription, import/assign Theme Builder header/footer templates, and complete desktop/mobile review before marking the Elementor experience configured."]};
 return {slug,sha256:createHash("sha256").update(zip).digest("hex"),zipBase64:zip.toString("base64"),previews:previewProductionPages(p),qa:elementorQa};
}

export function buildProductionTheme(proposalId:string,revision:number,plan:ProductionPlan){
 if(!/^[a-f0-9-]{36}$/i.test(proposalId)||!Number.isSafeInteger(revision)||revision<1||revision>1000000)throw Error("Invalid build identity");
 const p=ProductionPlanSchema.parse(plan);const qa=assessProduction(p);if(qa.blockers.length)throw Error("Resolve automated QA blockers before packaging");
 if(p.pages.some(x=>["wp-admin","wp-json","feed","author","wp-login","xmlrpc","robots","sitemap"].includes(x.slug)))throw Error("Reserved WordPress slug");
 if(p.builderMode==="elementor_pro")return buildElementorProductionTheme(proposalId,revision,p,qa);
 const slug="sitefoundry-"+proposalId.replaceAll("-","").toLowerCase();
 const files:Record<string,string>={};
 files[slug+"/style.css"]="/*\nTheme Name: Bennie Growth Custom "+proposalId.slice(0,8)+"\nDescription: Bespoke, editable WordPress site powered by the Bennie Growth Theme system.\nVersion: 1."+revision+"\nText Domain: "+slug+"\n*/\n"+productionCss(p);
 files[slug+"/functions.php"]=functionsPhp;
 files[slug+"/theme.json"]=growthThemeJson(p);
 files[slug+"/editor-style.css"]=editorStyle(p);
 files[slug+"/parts/header.html"]=blockSiteHeader(p);
 files[slug+"/parts/footer.html"]=blockSiteFooter(p);
 for(const template of ["front-page","page","index","404"] as const)files[slug+"/templates/"+template+".html"]=blockTemplate(template);
 const patterns=growthPatterns(slug);
 files[slug+"/patterns/hero.php"]=patterns.hero;
 files[slug+"/patterns/services.php"]=patterns.services;
 files[slug+"/patterns/faq.php"]=patterns.faq;
 files[slug+"/pages.json"]=JSON.stringify({brand:p.brand,logo:p.logo,art:p.art,contactMode:p.contactMode,owner:proposalId,pages:p.pages.map(x=>({slug:x.slug,title:x.title,description:x.description,html:renderPage(p,x,"wordpress")}))});
 files[slug+"/readme.txt"]="Bennie Growth Theme custom site. Revision "+revision+". Page content is seeded as native Gutenberg blocks; customers can edit page sections and primary navigation in WordPress. The theme includes an editor palette, reusable patterns and responsive templates. Install on a dedicated WordPress site. Configure agreed integrations, review all pages and assets, then obtain launch approval. No customer credentials included.";
 const zip=makeProductionZip(files);
 return {slug,sha256:createHash("sha256").update(zip).digest("hex"),zipBase64:zip.toString("base64"),previews:previewProductionPages(p),qa};
}
