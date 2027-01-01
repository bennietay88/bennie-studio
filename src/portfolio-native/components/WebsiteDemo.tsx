import { useDemoContent } from "../hooks/portfolioSiteContext";
import { useState } from "react";
import { ArrowUpRight, ArrowRight, Menu, X, ArrowDown } from "lucide-react";
import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import { ConceptWebsiteDemo } from "./ConceptWebsiteDemo";
import { DemoRequest } from "./DemoRequest";
import { CafeDemo, AcademyDemo, FloristDemo } from "./DistinctFlagships";
import { PropertyDemo } from "./PropertyDemo";
import { DistinctiveConceptDemo } from "./DistinctiveConceptDemo";
import { useDemoPage } from "../hooks/useDemoPage";
import { demoPhoto } from "../data/demoPhotos";
import { trackEvent } from "../utils/analytics";
import "./flagship-demo.css";

type Page = "home" | "services" | "contact" | "gallery" | "approach" | "first-visit";

const sites: Record<string,{brand:string,heading:string,eyebrow:string,paragraph:string,photo:string,eyebrow2:string,statement:string,sections:string[],cta:string}> = {
 "renovation-consultation-funnel":{
 brand:"HABITAT / ATELIER",heading:"Spaces to make your own.",eyebrow:"INTERIORS WITH INTENTION",paragraph:"Residential interiors shaped around your life, your rituals, and the things that matter.",photo:"https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1600&q=82",eyebrow2:"A THOUGHTFUL APPROACH",statement:"Built around the way you live.",sections:["Interior design","Renovation planning","Project gallery"],cta:"Discuss your space"
 },
 "professional-service-consultation-funnel":{
 brand:"NORTH / ADVISORY",heading:"Clarity changes everything.",eyebrow:"INDEPENDENT BUSINESS ADVISORY",paragraph:"Considered advice for the decisions that define your next chapter.",photo:"https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1600&q=82",eyebrow2:"THINK BIGGER. MOVE WITH PURPOSE.",statement:"Insight first. Progress follows.",sections:["Strategy & growth","Business transition","Financial planning"],cta:"Arrange a conversation"
 },
 "clinic-booking-funnel":{
 brand:"KIN / DENTAL",heading:"A healthier smile starts here.",eyebrow:"THOUGHTFUL DENTAL CARE",paragraph:"A calmer kind of dental visit, centered on understanding your needs and feeling at ease.",photo:"https://images.unsplash.com/photo-1606811971618-4486d14f3f99?auto=format&fit=crop&w=1600&q=82",eyebrow2:"GOOD CARE IS PERSONAL",statement:"Feel heard. Feel comfortable.",sections:["General dentistry","Smile consultations","Preventive care"],cta:"Explore appointments"
 }
};
function Flagship({sample,interactive}:{sample:WorkSample,interactive:boolean}){
 const content=useDemoContent(sample.id);
 const original=sites[sample.id];
 const config={...original,brand:content?.brand||original.brand,heading:content?.headline||original.heading,paragraph:content?.intro||original.paragraph,cta:content?.cta||original.cta};
 const extra:Page=sample.id==="renovation-consultation-funnel"?"gallery":sample.id==="professional-service-consultation-funnel"?"approach":"first-visit";
 const [page,setPage]=useDemoPage<Page>(["home","services",extra,"contact"],interactive,sample.id);
 const [mobileNav,setMobileNav]=useState(false);
 const navigate=(next:Page)=>{if(!interactive)return;setPage(next);setMobileNav(false);trackEvent("demo_engagement",{project:sample.id,action:next});};
 const isInterior=sample.id==="renovation-consultation-funnel";
 const isAdvisory=sample.id==="professional-service-consultation-funnel";
 const extraLabel=isInterior?"Project gallery":isAdvisory?"Our approach":"First visit";
 const photo=content?.heroImage||demoPhoto(isInterior?"interior":isAdvisory?"advisory":"dental");
 const serviceCopy=isInterior?["We plan room layouts, materials and furniture around daily routines. The concept stage considers light, flow and storage before finishes.","A staged renovation plan makes scope, priorities and budget trade-offs clear before work begins.","Explore three illustrative residential spaces and the material direction behind each."]:isAdvisory?["Review your market, positioning and operating model to identify the decisions with the biggest practical impact.","Plan ownership, succession or restructuring with a clear sequence of priorities and decision points.","Understand financial scenarios, cash-flow assumptions and resource trade-offs before committing to a plan."]:["A routine appointment begins with an oral health review and a discussion of the options appropriate to your needs.","Discuss what you would like to change, available options and the questions to ask before deciding on care.","Learn how check-ups, cleaning and personalised advice fit into an ongoing oral-health routine."];
 return <div className={"flagship flagship--"+(isInterior?"interior":isAdvisory?"advisory":"clinic")} data-testid="website-demo" data-mode={interactive?"interactive":"preview"}>
  <header className="flagship__head">
   <button className="flagship__brand" disabled={!interactive} onClick={()=>navigate("home")}>{config.brand}</button>
   <nav className="flagship__nav" aria-label="Demo site navigation">
    <button onClick={()=>navigate("home")} disabled={!interactive}>Home</button>
    <button onClick={()=>navigate("services")} disabled={!interactive}>Services</button>
    <button onClick={()=>navigate(extra)} disabled={!interactive}>{extraLabel}</button>
    <button onClick={()=>navigate("contact")} disabled={!interactive}>{isAdvisory?"Let's talk":isInterior?"Start a project":"Book a visit"} <ArrowUpRight size={13}/></button>
   </nav>
   {interactive&&<button className="flagship__menu" onClick={()=>setMobileNav(v=>!v)} aria-label="Toggle demo navigation" aria-expanded={mobileNav}>{mobileNav?<X size={18}/>:<Menu size={18}/>}</button>}
  </header>
  {mobileNav&&interactive&&<nav className="flagship__mobile-menu" aria-label="Mobile demo navigation"><button onClick={()=>navigate("home")}>Home</button><button onClick={()=>navigate("services")}>Services</button><button onClick={()=>navigate(extra)}>{extraLabel}</button><button onClick={()=>navigate("contact")}>Contact</button></nav>}
  {page==="home"?<main className="flagship__main">
    {isInterior?<div className="flagship__interior-hero">
      <div className="flagship__image-col"><img src={photo} alt="Contemporary residential interior design example" loading={interactive?"eager":"lazy"} fetchPriority={interactive?"high":"auto"} decoding="async"/><span className="flagship__image-index">01 / RESIDENTIAL SPACES</span></div>
      <div className="flagship__interior-copy"><p className="flagship__eyebrow">{config.eyebrow}</p><h1>{config.heading}</h1><p>{config.paragraph}</p><button onClick={()=>navigate("services")} disabled={!interactive} className="flagship__button">{config.cta} <ArrowUpRight size={17}/></button><span className="flagship__edition">STUDIO NOTES — 2026</span></div>
    </div>:isAdvisory?<div className="flagship__advisory-hero">
      <div className="flagship__advisory-heading"><span className="flagship__eyebrow">{config.eyebrow}</span><h1>{config.heading}</h1><div className="flagship__advisory-row"><p>{config.paragraph}</p><button className="flagship__button" disabled={!interactive} onClick={()=>navigate("services")}>Discover our approach <ArrowUpRight size={16}/></button></div></div>
      <div className="flagship__advisory-photo"><img src={photo} alt="Modern professional office interior" loading={interactive?"eager":"lazy"} fetchPriority={interactive?"high":"auto"} decoding="async"/><span>Independent thinking. Practical direction.</span></div>
    </div>:<div className="flagship__clinic-hero">
      <div className="flagship__clinic-content"><span className="flagship__pill">WELCOME TO KIN DENTAL</span><h1>{config.heading}</h1><p>{config.paragraph}</p><button className="flagship__button" disabled={!interactive} onClick={()=>navigate("services")}>Explore treatments <ArrowUpRight size={16}/></button><div className="flagship__clinic-benefits"><span>Patient-first care</span><span>Clear treatment options</span></div></div>
      <div className="flagship__clinic-photo"><img src={photo} alt="Bright, tidy dental consultation room" loading={interactive?"eager":"lazy"} fetchPriority={interactive?"high":"auto"} decoding="async"/><span className="flagship__clinic-floating">A little more comfort, every visit.</span></div>
    </div>}
    <div className="flagship__lower"><div><span className="flagship__eyebrow">{config.eyebrow2}</span><strong>{config.statement}</strong></div><button disabled={!interactive} onClick={()=>navigate("services")}>Explore services <ArrowDown size={15}/></button></div>
    {interactive&&<div className="flagship__extended"><div><span>01 / DISCOVER</span><h2>{isInterior?"A home begins with how you live.":isAdvisory?"A clear direction for complex decisions.":"Understand your care, one visit at a time."}</h2></div><p>{isInterior?"From early sketches to materials and the final details, every decision serves the way a space will be used.":isAdvisory?"A focused engagement starts with understanding the decision you face, the information available and the outcome you need.":"Explore treatment categories and learn what an initial visit may involve. Individual treatment decisions are always made with a qualified dental professional."}</p><div className="flagship__service-tiles">{config.sections.map((item,i)=><button key={item} onClick={()=>navigate("services")}><span>0{i+1}</span><strong>{item}</strong><ArrowUpRight size={16}/></button>)}</div><button className="flagship__button" onClick={()=>navigate(extra)}>{extraLabel} <ArrowUpRight size={16}/></button></div>}
  </main>:page==="services"?<main className="flagship__inner"><span className="flagship__eyebrow">{config.eyebrow2}</span><h1>{isInterior?"Our studio services":isAdvisory?"Expertise for what's next":"Care tailored to you"}</h1><p>{config.paragraph}</p><div className="mt-10 grid gap-6 md:grid-cols-3">{config.sections.map((item,i)=><article key={item} className="border-t border-current/30 py-5"><p className="flagship__eyebrow">0{i+1}</p><h2 className="my-4 text-2xl font-semibold">{item}</h2><p className="leading-7">{serviceCopy[i]}</p><button className="flagship__button" onClick={()=>navigate(isInterior&&i===2?"gallery":"contact")}>{isInterior&&i===2?"Explore gallery":"Explore next step"} <ArrowUpRight size={16}/></button></article>)}</div><button className="flagship__button" onClick={()=>navigate("contact")}>Next: start a conversation <ArrowUpRight size={16}/></button></main>:page===extra?<main className="flagship__inner"><span className="flagship__eyebrow">{extraLabel}</span><h1>{isInterior?"Spaces, considered.":isAdvisory?"From question to direction.":"Know what to expect."}</h1>{isInterior?<><p>Three illustrative residential design directions. Photographs are visual references, not commissioned project evidence.</p><div className="mt-10 grid gap-8 md:grid-cols-3">{[["The quiet living room","interior","Natural textures, a generous seating arrangement and soft daylight."],["A warm kitchen","interior-kitchen","A calm material palette and simple circulation for everyday rituals."],["An urban residence","property-1","Light, scale and a sense of arrival."]].map(([title,src,copy])=><article key={title}><img className="aspect-[4/5] w-full object-cover" src={demoPhoto(src)} alt={title}/><h2 className="mt-4 text-2xl font-semibold">{title}</h2><p className="mt-2 leading-7">{copy}</p></article>)}</div></>:<div className="mt-10 grid gap-8 md:grid-cols-3">{(isAdvisory?[["Understand","Clarify the decision, stakeholders and constraints."],["Evaluate","Compare realistic scenarios and assumptions."],["Act","Agree a sequenced plan and measures of progress."]]:[["Before your visit","Bring relevant information about your dental history and any concerns."],["At the appointment","Discuss your concerns and the clinician’s assessment before agreeing to treatment."],["After your visit","Ask about follow-up, preventive care and any recommended next steps."]]).map(([title,copy],i)=><article key={title} className="border-t border-current/30 py-5"><p className="flagship__eyebrow">0{i+1}</p><h2 className="my-4 text-2xl font-semibold">{title}</h2><p className="leading-7">{copy}</p></article>)}</div>}<button className="flagship__button" onClick={()=>navigate("contact")}>{config.cta} <ArrowUpRight size={16}/></button></main>:
   <main className="flagship__inner flagship__contact"><span className="flagship__eyebrow">LET'S CONNECT</span><h1>{isInterior?"Your next space begins here.":isAdvisory?"Let's make your next move.":"Let's plan your visit."}</h1><p>Try the sample journey below. No personal information, real enquiries or appointments are submitted.</p><DemoRequest key={sample.id} project={sample.id} mode={isInterior ? "design" : isAdvisory ? "advisory" : "dental"} services={config.sections} /><button onClick={()=>navigate("home")} className="flagship__button">Back to home <ArrowRight size={16}/></button></main>}
  <footer className="flagship__foot"><span>{config.brand}</span><span>INDEPENDENT FRONT-END DEMONSTRATION</span><a href="/portfolio">Browse all website work</a></footer>
 </div>;
}
export function WebsiteDemo({sample,interactive=false}:{sample:WorkSample,interactive?:boolean}){
 if (sample.id === "citrine-neighbourhood-cafe") return <CafeDemo sample={sample} interactive={interactive}/>;
 if (sample.id === "northstar-learning-academy") return <AcademyDemo sample={sample} interactive={interactive}/>;
 if (sample.id === "bloom-and-root-florist") return <FloristDemo sample={sample} interactive={interactive}/>;
 if (sample.id === "kinfolk-property-group") return <PropertyDemo sample={sample} interactive={interactive}/>;
 if (["form-and-field-architecture","solace-physiotherapy","arcana-creative-agency","the-willow-house","forge-industrial-solutions","peak-performance-studio","vaultcloud-saas","copperline-automotive","little-makers-lab","terra-landscape-works"].includes(sample.id)) return <DistinctiveConceptDemo sample={sample} interactive={interactive}/>;
 if (sample.profile) return <ConceptWebsiteDemo sample={sample} interactive={interactive}/>;
 return <Flagship sample={sample} interactive={interactive}/>;
}
