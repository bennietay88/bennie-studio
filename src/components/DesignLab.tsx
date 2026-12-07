import { publicAuditDescription } from "../lib/publicAuditDescriptions";
import React from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { DESIGN_DEMO_BRIEFS, createDemoConcept, compareDesigns } from "../lib/designConcepts";
import { DESIGN_PACKS } from "../lib/designPacks";
import { WebsiteRenderer } from "./WebsiteRenderer";

export function DesignStudyPreview() {
  const { briefId, concept } = useParams();
  const brief = DESIGN_DEMO_BRIEFS.find(b => b.id === briefId);
  const index = Number(concept);
  const website = React.useMemo(()=>brief && Number.isInteger(index) && index>=0 && index<3 ? createDemoConcept(brief,index) : null,[brief,index]);
  if (!website) return <main className="p-8"><h1>Design study unavailable</h1><Link to="/design-lab">Return to design studies</Link></main>;
  return <><Helmet><meta name="robots" content="noindex,nofollow"/></Helmet>
    <div className="bg-slate-950 px-4 py-2 text-center text-xs text-white">Illustrative design study · Not a real customer website · Forms are simulated</div>
    <WebsiteRenderer initialData={website} isTemplatePreview enableRealtime={false}/>
  </>;
}

export default function DesignLab() {
  const [briefId,setBriefId] = React.useState(DESIGN_DEMO_BRIEFS[0].id);
  const [index,setIndex] = React.useState(0);
  const [device,setDevice] = React.useState<"desktop"|"mobile">("desktop");
  const brief = DESIGN_DEMO_BRIEFS.find(b => b.id===briefId) || DESIGN_DEMO_BRIEFS[0];
  const comparison = React.useMemo(()=>compareDesigns(brief.packs.map((_,i)=>createDemoConcept(brief,i))),[brief]);
  const url = "/design-lab/preview/"+brief.id+"/"+index;
  return <main className="min-h-screen bg-[#f5f3ee] text-[#18242b]">
    <Helmet><title>Website Design Studies | Bennie Studio</title><meta name="description" content={publicAuditDescription("/design-lab", "")}/><link rel="canonical" href="https://app.bennietay.com/design-lab"/><meta property="og:url" content="https://app.bennietay.com/design-lab"/><meta property="og:image" content="https://app.bennietay.com/og-preview.svg"/></Helmet>
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-10">
      <nav className="flex flex-wrap items-center justify-between gap-3 text-sm"><Link to="/" className="font-bold">Bennie Studio</Link><Link to="/case-studies" className="underline">Case studies</Link></nav>
      <header className="my-12 max-w-3xl"><p className="text-xs font-bold uppercase tracking-widest">Design studies / 30 live concepts</p><h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">One business brief. Three design directions.</h1><p className="mt-4 text-lg leading-relaxed text-slate-600">Explore real renderer outputs across ten industries. These are illustrative concepts, not commissioned client projects or proof of commercial results.</p></header>
      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <aside><label htmlFor="design-industry" className="block text-sm font-bold">Business type</label><select id="design-industry" value={brief.id} onChange={e=>{setBriefId(e.target.value);setIndex(0);}} className="mt-2 w-full border border-slate-300 bg-white p-3">{DESIGN_DEMO_BRIEFS.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</select>
          <div className="mt-5 space-y-2">{brief.packs.map((pack,i)=><button key={pack} type="button" aria-pressed={index===i} onClick={()=>setIndex(i)} className={"w-full border p-3 text-left "+(index===i?"border-slate-900 bg-slate-900 text-white":"border-slate-300 bg-white")}><span className="block text-xs opacity-80">Concept {i+1}</span><span className="block font-semibold">{DESIGN_PACKS[pack].label}</span><span className="mt-2 flex gap-1"><span className="h-4 w-4 border border-black/15" style={{background:DESIGN_PACKS[pack].primaryColor}}/><span className="h-4 w-4 border border-black/15" style={{background:DESIGN_PACKS[pack].secondaryColor}}/></span></button>)}</div>
          <p className="mt-4 text-xs text-slate-600">{comparison.uniqueCompositions} of 3 distinct structural fingerprints. Automated structure check only; not a visual-quality score.</p>
          <Link to={"/generate-preview?mode=business&template="+brief.template+"&designPack="+brief.packs[index]} className="mt-6 block bg-[#18242b] p-3 text-center text-sm font-semibold text-white">Use this direction</Link>
        </aside>
        <section className="min-w-0 border border-slate-300 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3"><div className="flex gap-2">{(["desktop","mobile"] as const).map(d=><button key={d} aria-pressed={device===d} onClick={()=>setDevice(d)} className={"border px-3 py-2 text-sm "+(device===d?"bg-slate-900 text-white":"bg-white")}>{d==="desktop"?"Desktop":"Mobile"}</button>)}</div><Link to={url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">Open full website</Link></div>
          <div className="bg-slate-100 p-2 sm:p-4"><iframe key={url} title={brief.label+" — "+DESIGN_PACKS[brief.packs[index]].label} src={url} className="mx-auto block h-[720px] w-full border-0 bg-white" style={{maxWidth:device==="mobile"?390:"100%"}} loading="lazy"/></div>
        </section>
      </div>
    </div>
  </main>;
}
