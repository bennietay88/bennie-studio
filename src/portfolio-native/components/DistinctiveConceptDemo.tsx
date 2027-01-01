import {useState} from "react";
import {ArrowRight,Check} from "lucide-react";
import type {WorkSample} from "../../lib/unifiedPortfolioStudies";
import {useDemoContent} from "../hooks/portfolioSiteContext";
import {useDemoPage} from "../hooks/useDemoPage";
import {trackEvent} from "../utils/analytics";
import {FeaturedConceptPages,isFeaturedConcept} from "./FeaturedConceptPages";

type ConceptSpec={
 brand:string;eyebrow:string;headline:string;intro:string;cta:string;visual:"architecture"|"physio"|"creative"|"stay"|"industrial"|"movement"|"saas"|"automotive"|"playful"|"landscape";
 pages:string[];nav:Record<string,string>;features:string[];options:string[];action:string;note:string;
};
const SPECS:Record<string,ConceptSpec>={
 "form-and-field-architecture":{
  brand:"FORM / FIELD",eyebrow:"ARCHITECTURE & PLACE",headline:"Where form meets living.",intro:"Places designed with intention. A thoughtful balance of structure, light and everyday life.",cta:"Explore selected work",visual:"architecture",
  pages:["home","projects","approach","studio","contact"],nav:{projects:"Projects",approach:"Approach",studio:"Studio",contact:"Contact"},features:["Residential architecture","Spatial planning","Interior concepts"],options:["Residential","Hospitality","Workplace"],action:"Explore this project direction",note:"Illustrative architecture concept. Replace sample imagery and copy with approved studio work before launch."
 },
 "solace-physiotherapy":{
  brand:"solace.",eyebrow:"PHYSIOTHERAPY & RECOVERY",headline:"Move better. Feel more yourself.",intro:"Thoughtful, individual care for recovery, mobility and everyday movement.",cta:"Plan your first visit",visual:"physio",
  pages:["home","care","first-visit","practitioners","contact"],nav:{care:"Care", "first-visit":"First visit",practitioners:"Practitioners",contact:"Contact"},features:["Initial assessment","Sports recovery","Mobility care"],options:["Everyday mobility","Sports recovery","Post-injury support"],action:"Preview a care pathway",note:"Illustrative healthcare concept. Treatment descriptions and practitioner credentials must be clinically reviewed."
 },
 "arcana-creative-agency":{
  brand:"ARCANA®",eyebrow:"INDEPENDENT CREATIVE PRACTICE",headline:"Make a little noise. Mean every word.",intro:"Bold ideas, considered strategy and design that gives brands a recognizable point of view.",cta:"Start something",visual:"creative",
  pages:["home","work","capabilities","studio","contact"],nav:{work:"Work",capabilities:"Capabilities",studio:"Studio",contact:"Contact"},features:["Brand strategy","Digital identity","Campaign concepts"],options:["Brand strategy","Digital experience","Campaign direction"],action:"Explore a creative direction",note:"Independent creative concept. Use permissioned project work and accurate attribution before publication."
 },
 "the-willow-house":{
  brand:"THE WILLOW HOUSE",eyebrow:"SLOW DAYS, GOOD STAYS",headline:"Stay for the feeling.",intro:"A quiet place to gather your thoughts, discover a new neighbourhood and feel at home.",cta:"Explore your stay",visual:"stay",
  pages:["home","rooms","stay","contact"],nav:{rooms:"Rooms",stay:"The stay",contact:"Contact"},features:["Rooms","Neighbourhood guide","Guest information"],options:["Garden suite","Courtyard room","Family stay"],action:"Preview a stay selection",note:"Independent hospitality concept. Room descriptions, availability and booking links are illustrative."
 },
 "forge-industrial-solutions":{
  brand:"FORGE / INDUSTRIAL",eyebrow:"ENGINEERING & DELIVERY",headline:"Built to perform under pressure.",intro:"Practical engineering support for complex works and demanding operations.",cta:"Discuss a requirement",visual:"industrial",
  pages:["home","capabilities","projects","contact"],nav:{capabilities:"Capabilities",projects:"Projects",contact:"Contact"},features:["Fabrication","Project delivery","Technical support"],options:["Fabrication","Installation","Technical support"],action:"Preview a capability path",note:"Industrial concept. Certifications, safety standards and project credentials require verification."
 },
 "peak-performance-studio":{
  brand:"PEAK / MOVEMENT",eyebrow:"TRAIN WITH PURPOSE",headline:"Build your kind of strong.",intro:"Coaching for real life, steady progress and a better relationship with movement.",cta:"Explore training",visual:"movement",
  pages:["home","programmes","approach","contact"],nav:{programmes:"Programmes",approach:"Our approach",contact:"Contact"},features:["Personal coaching","Group sessions","First visit"],options:["Personal coaching","Small group","Movement foundations"],action:"Preview a training path",note:"Independent fitness concept. Coach credentials, programmes and schedules need verification."
 },
 "vaultcloud-saas":{
  brand:"VAULTCLOUD",eyebrow:"A CLEARER WAY TO WORK",headline:"Make every workflow feel lighter.",intro:"One thoughtful workspace for teams that need less friction and more momentum.",cta:"Explore the platform",visual:"saas",
  pages:["home","platform","use-cases","contact"],nav:{platform:"Platform","use-cases":"Use cases",contact:"Request a demo"},features:["Workflow visibility","Team collaboration","Operational insights"],options:["Operations","Client delivery","Team workflows"],action:"Preview a product workflow",note:"Illustrative SaaS concept. Product functionality, integrations and performance statements are not live claims."
 },
 "copperline-automotive":{
  brand:"COPPERLINE",eyebrow:"AUTOMOTIVE CARE, REDEFINED",headline:"Look after the drive.",intro:"Carefully considered servicing from routine maintenance through specialist attention.",cta:"Plan a service",visual:"automotive",
  pages:["home","services","workshop","contact"],nav:{services:"Services",workshop:"The workshop",contact:"Contact"},features:["Vehicle servicing","Inspections","Workshop support"],options:["Routine service","Vehicle inspection","Repair enquiry"],action:"Preview a service path",note:"Independent automotive concept. Service coverage, operating hours and workshop credentials require confirmation."
 },
 "little-makers-lab":{
  brand:"LITTLE MAKERS",eyebrow:"BRAVE IDEAS START SMALL",headline:"Big ideas begin with play.",intro:"Hands-on workshops that help young minds explore, invent and create with confidence.",cta:"Explore classes",visual:"playful",
  pages:["home","workshops","parent-guide","contact"],nav:{workshops:"Workshops","parent-guide":"Parent guide",contact:"Contact"},features:["Weekend workshops","Creative camps","Parent guide"],options:["Art & making","Design thinking","Creative exploration"],action:"Preview a workshop path",note:"Illustrative education concept. Age ranges, tutor credentials, safeguarding and schedules require verification."
 },
 "terra-landscape-works":{
  brand:"TERRA / LANDSCAPE",eyebrow:"SPACES FOR OUTSIDE LIFE",headline:"Grow a place of your own.",intro:"Outdoor spaces, thoughtfully designed for every season of your life.",cta:"Discuss your outdoor space",visual:"landscape",
  pages:["home","projects","services","contact"],nav:{projects:"Projects",services:"Services",contact:"Contact"},features:["Garden design","Landscape works","Maintenance"],options:["Garden design","Outdoor living","Landscape care"],action:"Explore an outdoor direction",note:"Independent landscape concept. Use genuine project photography and confirm service areas before launch."
 }
};
const PAGE_COPY:Record<string,{title:string;description:string}> = {
 projects:{title:"Selected projects.",description:"Explore illustrative project stories, spatial decisions and visual references."},
 approach:{title:"A considered process.",description:"Discover the decisions and stages that shape the work."},
 studio:{title:"The people behind the point of view.",description:"Introduce the team, working principles and verified studio information."},
 contact:{title:"Start a conversation.",description:"Choose a direction to preview the next step. Nothing is submitted from this demonstration."},
 care:{title:"Care that starts with listening.",description:"Explore treatment areas and clear information for the next step."},
 "first-visit":{title:"Know what to expect.",description:"A reassuring overview of the first appointment and the questions to ask."},
 practitioners:{title:"Meet your care team.",description:"A space for verified practitioner biographies and qualifications."},
 rooms:{title:"Find your kind of stay.",description:"Explore illustrative room types and the details that matter before a visit."},
 stay:{title:"The details make the stay.",description:"Show the experience, neighbourhood and practical guest information."},
 capabilities:{title:"What we bring to the brief.",description:"Explore capabilities, specialisms and project scope."},
 programmes:{title:"Find your starting point.",description:"Compare illustrative programme directions and choose a suitable first step."},
 platform:{title:"A calmer view of the work.",description:"Explore an illustrative product workspace and its core ideas."},
 "use-cases":{title:"Made for the way teams work.",description:"Choose a workflow to see how the product story could be organised."},
 services:{title:"Clear services. A considered next step.",description:"Explore service categories and understand what to ask before proceeding."},
 workshop:{title:"A closer look at the workshop.",description:"Show facilities, service standards and verified team information."},
 "parent-guide":{title:"A guide for parents.",description:"Make age fit, workshop formats and practical details easy to understand."},
};
export function DistinctiveConceptDemo({sample,interactive}:{sample:WorkSample;interactive:boolean}){
 const spec=SPECS[sample.id];
 const content=useDemoContent(sample.id);
 const [view,setView]=useDemoPage<string>(spec.pages,interactive,sample.id);
 const [choice,setChoice]=useState(spec.options[0]);
 const [complete,setComplete]=useState(false);
 const [menu,setMenu]=useState(false);
 const brand=content?.brand||spec.brand;
 const headline=content?.headline||spec.headline;
 const intro=content?.intro||spec.intro;
 const image=content?.heroImage||sample.image;
 const cta=content?.cta||spec.cta;
 const open=(next:string)=>{if(!interactive)return;setView(next);setComplete(false);setMenu(false);trackEvent("demo_engagement",{project:sample.id,action:"view_"+next});};
 const activate=()=>{if(!interactive)return;setComplete(true);trackEvent("demo_engagement",{project:sample.id,action:"preview_"+view,selection:choice});};
 const activeCopy=PAGE_COPY[view]||{title:spec.nav[view]||"Explore the concept.",description:"Explore the design direction and how the page can support the customer journey."};
 const isHome=view==="home";
 const header=<header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-10">
  <button type="button" onClick={()=>open("home")} className="text-left font-bold tracking-tight">{brand}</button>
  <nav aria-label="Concept website navigation" className="hidden items-center gap-6 text-sm md:flex">{spec.pages.filter(p=>p!=="home").map(page=><button key={page} type="button" onClick={()=>open(page)} className={view===page?"font-bold underline underline-offset-4":"opacity-70 hover:opacity-100"}>{spec.nav[page]||page}</button>)}</nav>
  <button type="button" onClick={()=>setMenu(v=>!v)} className="border px-3 py-2 text-sm md:hidden" aria-expanded={menu}>{menu?"Close":"Menu"}</button>
  <button type="button" onClick={()=>open("contact")} className="hidden border px-4 py-2 text-sm font-semibold md:block">{cta} ↗</button>
  {menu&&<nav className="absolute left-0 right-0 top-16 z-30 grid gap-2 border-b bg-white p-5 text-sm text-slate-900 shadow-lg md:hidden">{spec.pages.map(page=><button key={page} type="button" onClick={()=>open(page)} className="py-2 text-left">{page==="home"?"Home":spec.nav[page]||page}</button>)}</nav>}
 </header>;
 const media=<div className="relative min-h-[280px] overflow-hidden bg-slate-200">{image&&<img src={image} alt={sample.title+" concept imagery"} className="absolute inset-0 h-full w-full object-cover" loading="eager" decoding="async"/>}</div>;
 let hero:any;
 switch(spec.visual){
  case "architecture":
   hero=<section className="grid gap-0 lg:grid-cols-[.9fr_1.1fr]"><div className="flex flex-col justify-between bg-[#f3f0e8] p-7 sm:p-12"><p className="text-xs font-semibold uppercase tracking-[.22em] text-[#777064]">{spec.eyebrow}</p><div><h1 className="my-7 max-w-[10ch] font-serif text-5xl leading-[.98] tracking-[-.05em] sm:text-7xl">{headline}</h1><p className="max-w-md text-base leading-7 text-[#655f56]">{intro}</p><button onClick={()=>open("projects")} className="mt-8 border-b border-[#302e29] pb-2 text-sm font-semibold">{cta} ↗</button></div><p className="mt-12 text-xs uppercase tracking-widest text-[#777064]">Form / Field · Architecture and place</p></div>{media}</section>;
   break;
  case "physio":
   hero=<section className="grid gap-6 bg-[#eff6f1] p-6 sm:p-10 lg:grid-cols-[1fr_.9fr] lg:items-center"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#4b7b70]">{spec.eyebrow}</p><h1 className="mt-5 max-w-[12ch] font-semibold text-5xl leading-[1.02] tracking-[-.05em] text-[#214b45] sm:text-6xl">{headline}</h1><p className="mt-5 max-w-lg leading-7 text-[#56746d]">{intro}</p><button onClick={()=>open("first-visit")} className="mt-8 bg-[#285d55] px-6 py-4 text-sm font-bold text-white">{cta} ↗</button><p className="mt-6 text-xs text-[#56746d]">Clear information · Individual care · Practical next steps</p></div><div className="relative overflow-hidden rounded-t-[180px] bg-[#d4e4d8]">{media}</div></section>;
   break;
  case "creative":
   hero=<section className="grid min-h-[530px] gap-6 bg-[#20162d] p-7 text-[#f3edff] sm:p-12 lg:grid-cols-[1.15fr_.85fr]"><div className="flex flex-col justify-between"><p className="text-xs font-bold uppercase tracking-[.25em] text-[#b7ff5a]">{spec.eyebrow}</p><div><h1 className="my-8 max-w-[10ch] text-6xl font-black leading-[.88] tracking-[-.07em] sm:text-8xl">{headline}</h1><p className="max-w-lg text-base leading-7 text-white/70">{intro}</p><button onClick={()=>open("work")} className="mt-8 bg-[#b7ff5a] px-6 py-4 text-sm font-black text-[#20162d]">{cta} ↗</button></div><span className="text-xs uppercase tracking-[.2em] text-white/50">Brand / Digital / Campaign</span></div><div className="grid grid-rows-[1.2fr_.8fr] gap-3">{media}<div className="grid grid-cols-2 gap-3"><div className="bg-[#6c39be] p-5 text-lg font-bold">Strategy<br/>with intent</div><div className="bg-[#b7ff5a] p-5 text-lg font-bold text-[#20162d]">Design<br/>with edge</div></div></div></section>;
   break;
  case "stay":
   hero=<section className="relative min-h-[570px] overflow-hidden bg-[#314135] text-white">{image&&<img src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" loading="eager"/>}<div className="absolute inset-0 bg-gradient-to-r from-[#17251d]/90 via-[#17251d]/40 to-transparent"/><div className="relative flex min-h-[570px] max-w-3xl flex-col justify-center px-7 py-16 sm:px-14"><p className="text-xs font-bold uppercase tracking-[.25em] text-[#e3d3b6]">{spec.eyebrow}</p><h1 className="mt-6 max-w-[10ch] font-serif text-6xl leading-[.95] sm:text-8xl">{headline}</h1><p className="mt-6 max-w-lg text-lg leading-8 text-white/80">{intro}</p><button onClick={()=>open("rooms")} className="mt-9 w-fit border border-white/70 px-6 py-4 text-sm font-semibold">{cta} ↗</button></div></section>;
   break;
  case "industrial":
   hero=<section className="grid gap-0 bg-[#171c21] text-[#eff3ef] lg:grid-cols-[.9fr_1.1fr]"><div className="flex flex-col justify-center p-7 sm:p-12"><p className="text-xs font-bold uppercase tracking-[.25em] text-[#b8d0c5]">{spec.eyebrow}</p><h1 className="mt-6 text-5xl font-black uppercase leading-[.95] tracking-[-.05em] sm:text-7xl">{headline}</h1><p className="mt-6 text-base leading-7 text-white/65">{intro}</p><button onClick={()=>open("capabilities")} className="mt-8 w-fit bg-[#b8d0c5] px-6 py-4 text-sm font-black text-[#171c21]">{cta} ↗</button><div className="mt-12 grid grid-cols-3 gap-2 border-t border-white/20 pt-5 text-xs uppercase tracking-wider text-white/60"><span>Precision</span><span>Delivery</span><span>Support</span></div></div>{media}</section>;
   break;
  case "movement":
   hero=<section className="grid gap-6 bg-[#d8f16c] p-6 text-[#162317] sm:p-10 lg:grid-cols-[1.1fr_.9fr]"><div className="flex flex-col justify-center"><p className="text-xs font-black uppercase tracking-[.22em]">{spec.eyebrow}</p><h1 className="mt-6 max-w-[10ch] text-6xl font-black uppercase leading-[.88] tracking-[-.07em] sm:text-8xl">{headline}</h1><p className="mt-6 max-w-md text-base leading-7">{intro}</p><button onClick={()=>open("programmes")} className="mt-8 w-fit bg-[#162317] px-6 py-4 text-sm font-bold text-white">{cta} ↗</button></div><div className="relative min-h-[320px] overflow-hidden">{media}<span className="absolute bottom-4 right-4 bg-white px-4 py-3 text-xs font-black uppercase">Train / Move / Grow</span></div></section>;
   break;
  case "saas":
   hero=<section className="grid gap-6 bg-[#111c39] p-6 text-[#f5f7ff] sm:p-10 lg:grid-cols-[.9fr_1.1fr]"><div className="flex flex-col justify-center"><p className="text-xs font-bold uppercase tracking-[.2em] text-[#a9c0ff]">{spec.eyebrow}</p><h1 className="mt-6 text-5xl font-bold leading-[.98] tracking-[-.05em] sm:text-7xl">{headline}</h1><p className="mt-6 leading-7 text-white/70">{intro}</p><button onClick={()=>open("platform")} className="mt-8 w-fit bg-[#92b0ff] px-6 py-4 text-sm font-bold text-[#111c39]">{cta} ↗</button></div><div className="border border-white/15 bg-[#202f56] p-4 sm:p-7"><div className="flex justify-between border-b border-white/15 pb-4 text-xs"><b>{brand} / Workspace</b><span className="text-[#9db6ff]">Preview interface</span></div><div className="mt-6 grid grid-cols-2 gap-3"><div className="col-span-2 bg-[#17264a] p-5"><span className="text-xs text-white/50">WORKSPACE OVERVIEW</span><div className="mt-3 h-3 w-2/3 bg-[#8eabf6]"/><div className="mt-2 h-2 w-1/2 bg-white/20"/></div>{["Pipeline","Projects","Team","Insights"].map(x=><div key={x} className="bg-[#17264a] p-4"><span className="text-xs text-white/55">{x}</span><div className="mt-4 h-2 w-full bg-[#8eabf6]/70"/></div>)}</div></div></section>;
   break;
  case "automotive":
   hero=<section className="relative min-h-[550px] overflow-hidden bg-[#171716] text-white">{image&&<img src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" loading="eager"/>}<div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/50 to-transparent"/><div className="relative flex min-h-[550px] max-w-3xl flex-col justify-center px-7 py-16 sm:px-14"><p className="text-xs font-bold uppercase tracking-[.24em] text-[#d69b69]">{spec.eyebrow}</p><h1 className="mt-6 max-w-[10ch] text-6xl font-black leading-[.9] tracking-[-.06em] sm:text-8xl">{headline}</h1><p className="mt-6 max-w-lg text-lg leading-8 text-white/75">{intro}</p><button onClick={()=>open("services")} className="mt-9 w-fit border border-[#d69b69] px-6 py-4 text-sm font-bold text-[#f1c093]">{cta} ↗</button></div></section>;
   break;
  case "playful":
   hero=<section className="grid gap-6 bg-[#fff5d9] p-6 text-[#27334c] sm:p-10 lg:grid-cols-[1fr_.9fr] lg:items-center"><div><p className="text-xs font-black uppercase tracking-[.2em] text-[#8d6b22]">{spec.eyebrow}</p><h1 className="mt-6 max-w-[10ch] text-6xl font-black leading-[.92] tracking-[-.06em] sm:text-7xl">{headline}</h1><p className="mt-6 max-w-md text-base leading-7">{intro}</p><button onClick={()=>open("workshops")} className="mt-8 rounded-full bg-[#4054a5] px-7 py-4 text-sm font-bold text-white">{cta} ↗</button></div><div className="relative min-h-[320px] overflow-hidden rounded-[38%_62%_52%_48%] bg-[#e1e6ff]">{media}<div className="absolute bottom-4 left-4 rounded-full bg-[#f7d46a] px-4 py-3 text-xs font-bold">Create · Explore · Make</div></div></section>;
   break;
  default:
   hero=<section className="grid gap-0 bg-[#e8eee4] text-[#2c4132] lg:grid-cols-[1fr_1fr]"><div className="flex flex-col justify-center p-7 sm:p-12"><p className="text-xs font-bold uppercase tracking-[.2em] text-[#55735a]">{spec.eyebrow}</p><h1 className="mt-6 max-w-[10ch] font-serif text-6xl leading-[.98] sm:text-7xl">{headline}</h1><p className="mt-6 max-w-md text-base leading-7">{intro}</p><button onClick={()=>open("projects")} className="mt-8 w-fit border-b border-[#2c4132] pb-2 text-sm font-semibold">{cta} ↗</button></div><div className="min-h-[350px]">{media}</div></section>;
 }
 if(isFeaturedConcept(sample.id)){
  return <main data-testid="website-demo" data-mode={interactive?"interactive":"preview"} data-layout={spec.visual} className="min-h-screen bg-white text-slate-900">
   <div className="relative">{header}</div>
   <FeaturedConceptPages sample={sample} view={view} hero={hero} interactive={interactive} onNavigate={open}/>
   <footer className="border-t border-current/15 px-5 py-7 text-xs leading-6 text-slate-500 sm:px-10"><span className="font-semibold text-slate-700">{brand}</span> · Independent design concept. {spec.note} All interactions are illustrative; nothing is sent, saved or booked.</footer>
  </main>;
 }
 return <main data-testid="website-demo" data-mode={interactive?"interactive":"preview"} data-layout={spec.visual} className="min-h-screen bg-white text-slate-900">
  <div className="relative">{header}</div>
  {isHome?hero:<section className={"px-6 py-16 sm:px-12 sm:py-24 "+(spec.visual==="creative"?"bg-[#20162d] text-white":spec.visual==="industrial"?"bg-[#171c21] text-white":spec.visual==="physio"?"bg-[#eff6f1] text-[#214b45]":spec.visual==="movement"?"bg-[#d8f16c] text-[#162317]":spec.visual==="saas"?"bg-[#111c39] text-white":spec.visual==="playful"?"bg-[#fff5d9] text-[#27334c]":"bg-[#f3f0e8] text-[#302e29]")}>
    <p className="text-xs font-bold uppercase tracking-[.2em] opacity-65">{spec.nav[view]||view}</p><h1 className="mt-5 max-w-4xl text-5xl font-semibold leading-[.98] tracking-[-.05em] sm:text-7xl">{activeCopy.title}</h1><p className="mt-6 max-w-2xl text-base leading-7 opacity-75">{activeCopy.description}</p>
    <div className="mt-10 grid gap-4 sm:grid-cols-3">{spec.features.map((feature,i)=><article key={feature} className="border-t border-current/25 pt-5"><span className="text-xs opacity-55">0{i+1}</span><h2 className="mt-3 text-xl font-semibold">{feature}</h2><p className="mt-3 text-sm leading-6 opacity-65">Add the verified information and imagery for this part of the experience.</p></article>)}</div>
   </section>}
  <section className="mx-auto max-w-7xl px-5 py-14 sm:px-10">
   <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-slate-500">A simple next step</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Explore a direction.</h2></div><span className="text-sm text-slate-500">Interactive concept only</span></div>
   <div className="mt-7 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><label className="grid gap-2 text-sm font-semibold">Choose an area of interest<select value={choice} onChange={e=>{setChoice(e.target.value);setComplete(false);trackEvent("demo_engagement",{project:sample.id,action:"select_direction",selection:e.target.value});}} className="min-h-12 border border-slate-300 bg-white px-4 py-3">{spec.options.map(option=><option key={option}>{option}</option>)}</select></label><button type="button" onClick={activate} className="inline-flex min-h-12 items-center justify-center gap-2 bg-[#15191f] px-5 py-3 text-sm font-bold text-white">Preview next step <ArrowRight className="h-4 w-4"/></button></div>
   {complete&&<p role="status" className="mt-4 border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><Check className="mr-2 inline h-4 w-4"/>Preview state: {choice}. Nothing has been sent or booked.</p>}
  </section>
  <footer className="border-t px-5 py-7 text-xs leading-6 text-slate-500 sm:px-10"><span className="font-semibold text-slate-700">{brand}</span> · Independent website concept. {spec.note} All interactions are illustrative; no contact details, appointments, purchases or transactions are collected.</footer>
 </main>;
}
