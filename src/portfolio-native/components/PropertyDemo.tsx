import { useDemoContent } from "../hooks/portfolioSiteContext";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Heart, Search, SlidersHorizontal } from "lucide-react";
import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import { useDemoPage } from "../hooks/useDemoPage";
import { demoPhoto } from "../data/demoPhotos";
import { trackEvent } from "../utils/analytics";

const listings = [
  {id:"oak",name:"The Oak Residence",area:"Suburban",type:"House",beds:4,price:1280000,photo:"property-1",copy:"Generous living spaces, garden views and a quieter residential setting.",features:["4 bedrooms","Family living","Garden setting"]},
  {id:"loft",name:"The City Loft",area:"City",type:"Apartment",beds:2,price:720000,photo:"interior-kitchen",copy:"An open living area with thoughtful storage and a warm, minimal interior.",features:["2 bedrooms","Open-plan living","City location"]},
  {id:"courtyard",name:"Courtyard House",area:"Suburban",type:"House",beds:3,price:980000,photo:"interior",copy:"A calm family retreat with a flexible floor plan and natural finishes.",features:["3 bedrooms","Courtyard feel","Flexible layout"]},
  {id:"garden",name:"Garden Lane Home",area:"Suburban",type:"Townhouse",beds:3,price:1050000,photo:"property-1",copy:"A practical home concept with a softer connection to outdoor space.",features:["3 bedrooms","Townhouse","Outdoor space"]},
  {id:"river",name:"Riverside Apartment",area:"City",type:"Apartment",beds:2,price:640000,photo:"interior-kitchen",copy:"A compact city home concept with simple, considered interiors.",features:["2 bedrooms","Apartment","City location"]},
  {id:"terrace",name:"The Terrace Residence",area:"Suburban",type:"Townhouse",beds:4,price:1350000,photo:"interior",copy:"A larger home concept with adaptable spaces for changing routines.",features:["4 bedrooms","Townhouse","Flexible spaces"]},
];
const money=(n:number)=>"RM"+n.toLocaleString("en-MY");
const fieldClass="min-h-11 border border-[#233128]/25 bg-white px-3 py-2 text-sm text-[#233128]";
const filterClass="grid gap-2 text-sm font-semibold text-[#43534a]";

export function PropertyDemo({sample,interactive}:{sample:WorkSample;interactive:boolean}){
  const content=useDemoContent(sample.id);
  const [view,setView]=useDemoPage(["home","listings","property","viewing"] as const,interactive,sample.id);
  const [type,setType]=useState("All");
  const [area,setArea]=useState("All");
  const [budget,setBudget]=useState("Any");
  const [beds,setBeds]=useState("Any");
  const [query,setQuery]=useState("");
  const [saved,setSaved]=useState<string[]>([]);
  const [savedOnly,setSavedOnly]=useState(false);
  const [params]=useSearchParams();
  const [chosen,setChosen]=useState(()=>listings.some(item=>item.id===params.get("listing"))?params.get("listing")!:listings[0].id);
  const [time,setTime]=useState("Weekend morning");
  const [reason,setReason]=useState("I'd like to understand the property");
  const [complete,setComplete]=useState(false);
  const listing=listings.find(item=>item.id===(view==="property"&&params.get("listing")?params.get("listing"):chosen))||listings[0];
  const filtered=listings.filter(item=>
    (type==="All"||item.type===type)&&
    (area==="All"||item.area===area)&&
    (budget==="Any"||item.price<=Number(budget))&&
    (beds==="Any"||item.beds>=Number(beds))&&
    (!savedOnly||saved.includes(item.id))&&
    (query.trim()===""||(item.name+" "+item.area+" "+item.type).toLowerCase().includes(query.trim().toLowerCase()))
  );
  const open=(next:typeof view,id?:string)=>{if(interactive){setView(next,id?"?listing="+encodeURIComponent(id):"");setComplete(false);trackEvent("demo_engagement",{project:sample.id,action:next});}};
  const toggleSaved=(id:string)=>{if(!interactive)return;setSaved(previous=>previous.includes(id)?previous.filter(value=>value!==id):[...previous,id]);trackEvent("demo_engagement",{project:sample.id,action:"save_listing"});};
  const resetFilters=()=>{setType("All");setArea("All");setBudget("Any");setBeds("Any");setQuery("");setSavedOnly(false);};
  const requestViewing=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();if(!interactive)return;setComplete(true);trackEvent("demo_engagement",{project:sample.id,action:"viewing_preview"});};
  const PropertyCard=({item}:{item:typeof listings[number]})=><article key={item.id} className="overflow-hidden border border-[#233128]/15 bg-white">
    <button type="button" disabled={!interactive} onClick={()=>{setChosen(item.id);open("property",item.id);}} className="block w-full text-left">
      <img src={demoPhoto(item.photo)} alt={item.name+" illustrative property"} className="aspect-[4/3] w-full object-cover" loading="lazy"/>
    </button>
    <div className="p-5">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#8a5e39]">{item.area} · {item.type}</p><h3 className="mt-2 font-serif text-2xl">{item.name}</h3></div>
        <button type="button" disabled={!interactive} onClick={()=>toggleSaved(item.id)} aria-label={(saved.includes(item.id)?"Remove saved ":"Save ")+item.name} aria-pressed={saved.includes(item.id)} className="grid h-10 w-10 flex-shrink-0 place-items-center border border-[#233128]/20"><Heart size={17} fill={saved.includes(item.id)?"currentColor":"none"}/></button>
      </div>
      <p className="mt-3 text-sm text-[#5e6a61]">{item.beds} bedrooms</p>
      <p className="mt-2 text-xl font-semibold">{money(item.price)}</p>
      <button type="button" disabled={!interactive} onClick={()=>{setChosen(item.id);open("property",item.id);}} className="mt-4 inline-flex min-h-10 items-center gap-2 border-b border-[#233128] text-sm font-semibold">View property <ArrowUpRight size={15}/></button>
    </div>
  </article>;

  return <div data-testid="website-demo" data-mode={interactive?"interactive":"preview"} className="min-h-dvh bg-[#f1f0e8] text-[#233128]">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#233128]/25 px-5 py-5 sm:px-10">
      <button disabled={!interactive} className="font-serif text-3xl" onClick={()=>open("home")}>{content?.brand||<>kinfolk<span className="text-[#8a5e39]">.</span></>}</button>
      <nav className="flex flex-wrap items-center gap-4 text-sm font-medium" aria-label="Property navigation">
        <button disabled={!interactive} onClick={()=>open("listings")}>Find a home</button>
        <button disabled={!interactive} onClick={()=>{setSavedOnly(true);open("listings");}}>Saved ({saved.length})</button>
        <button disabled={!interactive} onClick={()=>open("viewing")}>Arrange a viewing</button>
      </nav>
    </header>

    {view==="home"?<main>
      <section className="relative flex min-h-[560px] items-end overflow-hidden px-5 pb-10 pt-28 sm:px-12">
        <img src={content?.heroImage||demoPhoto("property-1")} alt="Contemporary residential property" fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover"/>
        <div className="relative max-w-xl bg-[#f1f0e8] p-7 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[.2em]">A more considered property search</p>
          <h1 className="mt-5 font-serif text-[clamp(3.1rem,6vw,6rem)] leading-[.96]">{content?.headline||"Find where life feels right."}</h1>
          <p className="my-5 text-base leading-7">{content?.intro||"Explore thoughtfully selected homes and the details that make a place feel like yours."}</p>
          <button disabled={!interactive} onClick={()=>open("listings")} className="bg-[#233128] px-6 py-4 font-semibold text-white">{content?.cta||"Explore listings"} <ArrowRight className="ml-2 inline" size={16}/></button>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#8a5e39]">The selection</p><h2 className="my-3 font-serif text-4xl">Places with possibility.</h2></div><button disabled={!interactive} onClick={()=>open("listings")} className="inline-flex items-center gap-2 border-b border-current pb-2 text-sm font-semibold">Browse all homes <ArrowUpRight size={15}/></button></div>
        <div className="mt-7 grid gap-6 md:grid-cols-3">{listings.slice(0,3).map(item=><PropertyCard key={item.id} item={item}/>)}</div>
      </section>
      <section className="bg-[#e5e4d9] px-5 py-12 sm:px-10"><div className="mx-auto grid max-w-7xl gap-7 md:grid-cols-[.8fr_1.2fr]"><div><p className="text-xs font-bold uppercase tracking-widest text-[#8a5e39]">A useful starting point</p><h2 className="mt-3 max-w-lg font-serif text-4xl">A clearer way to compare the details.</h2></div><div className="grid gap-4 sm:grid-cols-3">{[["Browse","Explore a range of sample homes."],["Compare","Narrow by type, area and budget."],["Arrange","Preview a viewing request for a selected home."]].map(([title,copy])=><div key={title} className="border-t border-[#233128]/25 pt-4"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#5e6a61]">{copy}</p></div>)}</div></div></section>
    </main>:view==="listings"?<main className="mx-auto max-w-7xl px-5 py-12 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#8a5e39]">Property selection</p><h1 className="mt-3 font-serif text-5xl">Find a home.</h1><p className="mt-3 text-[#5e6a61]">Search and filter the illustrative property collection.</p></div><button disabled={!interactive} onClick={()=>setSavedOnly(v=>!v)} aria-pressed={savedOnly} className="inline-flex min-h-11 items-center gap-2 border border-[#233128]/30 px-4 text-sm font-semibold"><Heart size={16} fill={savedOnly?"currentColor":"none"}/> {savedOnly?"Showing saved":"Saved homes"} ({saved.length})</button></div>
      <div className="mt-8 grid gap-4 border border-[#233128]/15 bg-[#e5e4d9] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className={filterClass+" lg:col-span-2"}>Search homes <span className="relative"><Search className="absolute left-3 top-3.5 text-[#66746a]" size={16}/><input disabled={!interactive} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name, type or area" className={fieldClass+" w-full pl-9"}/></span></label>
        <label className={filterClass}>Property type<select disabled={!interactive} value={type} onChange={e=>setType(e.target.value)} className={fieldClass}>{["All","House","Apartment","Townhouse"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label className={filterClass}>Area<select disabled={!interactive} value={area} onChange={e=>setArea(e.target.value)} className={fieldClass}>{["All","City","Suburban"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label className={filterClass}>Max. budget<select disabled={!interactive} value={budget} onChange={e=>setBudget(e.target.value)} className={fieldClass}><option value="Any">Any budget</option><option value="800000">RM800,000</option><option value="1000000">RM1,000,000</option><option value="1200000">RM1,200,000</option><option value="1500000">RM1,500,000</option></select></label>
        <label className={filterClass}>Bedrooms<select disabled={!interactive} value={beds} onChange={e=>setBeds(e.target.value)} className={fieldClass}><option value="Any">Any</option><option value="2">2+</option><option value="3">3+</option><option value="4">4+</option></select></label>
        <div className="flex items-end"><button disabled={!interactive} onClick={resetFilters} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4"><SlidersHorizontal size={15}/> Clear filters</button></div>
      </div>
      <div className="mt-7 flex items-center justify-between gap-3"><p className="text-sm text-[#5e6a61]" role="status">{filtered.length} sample {filtered.length===1?"home":"homes"} shown</p><p className="text-xs text-[#758078]">All prices and listings are fictional.</p></div>
      <div className="mt-4 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{filtered.map(item=><PropertyCard key={item.id} item={item}/>)}</div>
      {filtered.length===0&&<div className="border border-dashed border-[#233128]/30 p-9 text-center"><h2 className="font-serif text-2xl">No homes match those filters.</h2><p className="mt-2 text-sm text-[#5e6a61]">Try changing your search or budget.</p><button disabled={!interactive} onClick={resetFilters} className="mt-4 border border-current px-4 py-2 text-sm font-semibold">Clear filters</button></div>}
    </main>:view==="property"?<main className="mx-auto max-w-6xl px-5 py-12 sm:px-10">
      <button disabled={!interactive} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4" onClick={()=>open("listings")}><ArrowLeft size={15}/> All listings</button>
      <img src={demoPhoto(listing.photo)} alt={listing.name+" illustrative property"} className="aspect-[16/8] w-full object-cover"/>
      <div className="mt-8 grid gap-9 md:grid-cols-[1fr_auto]"><div><p className="text-xs font-bold uppercase tracking-widest text-[#8a5e39]">{listing.area} · {listing.type}</p><h1 className="mt-3 font-serif text-5xl">{listing.name}</h1><p className="my-4 max-w-2xl text-lg leading-7">{listing.copy}</p><p className="text-sm text-[#5e6a61]">Illustrative property · {listing.beds} bedrooms</p><div className="mt-7 border-t border-[#233128]/20 pt-5"><h2 className="font-serif text-2xl">At a glance</h2><div className="mt-4 flex flex-wrap gap-2">{listing.features.map(feature=><span key={feature} className="border border-[#233128]/20 px-3 py-2 text-sm">{feature}</span>)}</div></div></div>
        <aside className="h-fit min-w-60 border border-[#233128]/20 bg-white p-6"><p className="text-sm text-[#5e6a61]">Illustrative asking price</p><p className="mt-2 text-3xl font-semibold">{money(listing.price)}</p><button disabled={!interactive} onClick={()=>{setChosen(listing.id);open("viewing",listing.id);}} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 bg-[#233128] px-5 py-3 text-sm font-semibold text-white">Arrange a viewing <ArrowUpRight size={16}/></button><button disabled={!interactive} onClick={()=>toggleSaved(listing.id)} aria-pressed={saved.includes(listing.id)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 border border-[#233128]/25 px-4 py-2 text-sm font-semibold"><Heart size={16} fill={saved.includes(listing.id)?"currentColor":"none"}/>{saved.includes(listing.id)?"Saved":"Save this home"}</button></aside>
      </div>
      <p className="mt-8 border-t border-[#233128]/15 pt-5 text-xs leading-6 text-[#718078]">Fictional property content and indicative prices for demonstration only. Real listing details, availability and terms would be confirmed by the agent.</p>
    </main>:
    <main className="mx-auto max-w-3xl px-5 py-14 sm:px-10">
      <p className="text-xs font-bold uppercase tracking-widest text-[#8a5e39]">Sample viewing request</p><h1 className="mt-3 font-serif text-5xl">Make time to see a place.</h1><p className="my-5 leading-7 text-[#5e6a61]">Choose an illustrative property and preferred time. No contact details are requested and no appointment is booked.</p>
      {complete?<div role="status" className="border border-[#233128]/25 bg-white p-6"><div className="flex items-center gap-2 font-semibold"><Check size={18}/> Viewing preview ready</div><h2 className="mt-4 font-serif text-3xl">{listing.name}</h2><p className="mt-3">{time} · {reason}</p><p className="mt-4 text-sm text-[#5e6a61]">Nothing has been sent or reserved. Your choices have not been saved.</p><button className="mt-5 border border-current px-4 py-2 text-sm font-semibold" onClick={()=>setComplete(false)}>Edit preview</button></div>:<form onSubmit={requestViewing} className="grid gap-5 border border-[#233128]/20 bg-white p-6 sm:p-8"><label className="grid gap-2 text-sm font-semibold">Property<select className={fieldClass} value={chosen} onChange={e=>setChosen(e.target.value)}>{listings.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold">Preferred time<select className={fieldClass} value={time} onChange={e=>setTime(e.target.value)}>{["Weekend morning","Weekend afternoon","Weekday evening"].map(x=><option key={x}>{x}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold">What would you like to discuss?<select className={fieldClass} value={reason} onChange={e=>setReason(e.target.value)}>{["I'd like to understand the property","I'd like to compare similar homes","I have a question about the viewing"].map(x=><option key={x}>{x}</option>)}</select></label><button type="submit" disabled={!interactive} className="min-h-12 bg-[#233128] px-5 py-3 font-semibold text-white disabled:opacity-50">Preview viewing request <ArrowRight className="ml-2 inline" size={16}/></button></form>}
    </main>}
    <footer className="border-t border-[#233128]/25 px-5 py-8 text-sm"><span className="font-semibold">Kinfolk Property</span> · Independent property concept · No live listings or viewing appointments.</footer>
  </div>;
}
