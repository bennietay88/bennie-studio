import { useState } from "react";
import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import { DEMO_PAGES } from "../data/flagshipSelection";
import { useDemoContent } from "../hooks/portfolioSiteContext";
import { useDemoPage } from "../hooks/useDemoPage";
import { DemoSiteHeader } from "./DemoSiteHeader";
import { DemoGuide } from "./DemoGuide";
import { professionalSites } from "./professionalSites";
import "./professional-sites.css";

const reports = {
  "Overview": [["Sales","$48,200"],["Expenses","$31,600"],["Net income","$16,600"]],
  "Cash flow": [["Opening cash","$23,800"],["Net movement","+$5,400"],["Closing cash","$29,200"]],
  "Tax calendar": [["Collect records","Week 1"],["Review draft","Week 2"],["Approve figures","Week 3"]]
};
function BusinessView() {
  const [tab,setTab] = useState<keyof typeof reports>("Overview");
  return <section className="business-view">
    <small>Illustrative data / June</small><h2>Business snapshot</h2>
    <div className="report-tabs">{(Object.keys(reports) as Array<keyof typeof reports>).map(key=>
      <button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{key}</button>)}</div>
    <dl aria-live="polite">{reports[tab].map(([label,value])=>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

type Props = { sample: WorkSample; interactive: boolean };
export function ProfessionalConceptJourney({sample,interactive}: Props) {
  const site = professionalSites[sample.id as keyof typeof professionalSites];
  const content = useDemoContent(sample.id);
  const pages = DEMO_PAGES[sample.id];
  const [,catalog,guide] = pages;
  const [view,open] = useDemoPage(pages,interactive,sample.id);
  const [index,select] = useState(0);
  const [focus,setFocus] = useState(site.options[0]);
  const [preference,setPreference] = useState(site.choices[0]);
  const [complete,setComplete] = useState(false);
  const [question,setQuestion] = useState(-1);
  const active = site.offerings[index];
  const choose = (i:number) => { select(i); setComplete(false); };
  const photo = content?.heroImage || "/images/concepts/"+sample.id+".webp";
  const links = [{page:catalog,label:site.catalog},{page:guide,label:site.guide}];
  const intro = <div><small>{sample.industry}</small><h1>{content?.headline || site.heading}</h1>
    <p>{content?.intro || site.intro}</p>
    <button className="pro-action" onClick={()=>open(catalog)}>Explore {site.catalog.toLowerCase()} →</button></div>;
  const steps = <section><small>{site.guide}</small><h2>{site.guideTitle}</h2>
    <div className="pro-list">{site.steps.map(([name,description],i)=>
      <article key={name}><small>0{i+1}</small><h3>{name}</h3><p>{description}</p></article>)}</div></section>;
  const faq = <section><h2>Common questions</h2>{site.questions.map(([q,a],i)=>
    <div key={q} className="pro-question">
      <button aria-expanded={i===question} onClick={()=>setQuestion(question===i?-1:i)}>{q}<span aria-hidden>{question===i?"−":"+"}</span></button>
      {question===i && <p>{a}</p>}
    </div>)}</section>;
  return <div data-testid="website-demo" data-mode={interactive?"interactive":"preview"} data-layout={site.style}
    className={"professional-site pro-"+site.style}>
    <DemoSiteHeader brand={content?.brand || site.brand} links={links} active={view} ctaLabel={content?.cta || site.action}
      onNavigate={open} theme={site.style==="skin"?"wellness":"authority"} interactive={interactive}/>
    <main key={view}>
      <fieldset disabled={!interactive}>
      {view==="home" && <>
        <section className="pro-hero pro-split">{intro}
          {site.style==="ledger" ? <BusinessView/> : <img src={photo} fetchPriority="high" alt=""/>}
        </section>
        <section><small>{site.catalog}</small><h2>{site.title}</h2>
          <div className="pro-list">{site.offerings.map(([name,meta,description],i)=>
            <article key={name}><small>{meta}</small><h3>{name}</h3><p>{description}</p>
              <button onClick={()=>{choose(i);open(catalog)}}>Explore {name.toLowerCase()} →</button></article>)}</div>
        </section>
        {steps}
      </>}
      {view===catalog && <>
        <section><small>{site.catalog}</small><h1>{site.title}</h1>
          <div className="pro-split pro-picker">
            <div>{site.offerings.map(([name],i)=>
              <button key={name} aria-pressed={index===i} onClick={()=>choose(i)}>{name}<span aria-hidden>↗</span></button>)}</div>
            <article className="pro-panel" aria-live="polite"><small>{active[1]}</small>
              <h2>{active[0]}</h2><p>{active[2]}</p><h3>What’s included</h3><p>{active[3]}</p>
              <button className="pro-action" onClick={()=>open("contact")}>Enquire about this service →</button>
            </article>
          </div>
        </section>
        {site.style==="ledger" ? <BusinessView/> : steps}
      </>}
      {view===guide && <>
        <section className="pro-split"><div><small>{site.guide}</small><h1>{site.guideTitle}</h1>
          {site.steps.map(([name,description],i)=><article key={name}><h3>0{i+1} / {name}</h3><p>{description}</p></article>)}</div>
          <img src={photo} alt=""/></section>
        {faq}
      </>}
      {view==="contact" && <>
        <section className="pro-split">
          <div><small>{site.name}</small><h1>{site.action}</h1><p>{site.notice}</p>
            <p>Try a sample request. Nothing is sent, saved or booked.</p></div>
          {complete ? <article role="status" className="pro-panel">
            <small>Preview prepared</small><h2>Your request</h2>
            <p>{site.topic} · {active[0]}</p><p>{site.field} · {focus}</p><p>{site.preference} · {preference}</p>
            <button className="pro-action" onClick={()=>setComplete(false)}>Edit preview</button>
          </article> : <form className="pro-panel" onSubmit={e=>{e.preventDefault();setComplete(true)}}>
            <label>{site.topic}<select value={index} onChange={e=>choose(Number(e.target.value))}>
              {site.offerings.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select></label>
            <label>{site.field}<select value={focus} onChange={e=>setFocus(e.target.value)}>
              {site.options.map(value=><option key={value}>{value}</option>)}</select></label>
            <label>{site.preference}<select value={preference} onChange={e=>setPreference(e.target.value)}>
              {site.choices.map(value=><option key={value}>{value}</option>)}</select></label>
            <button className="pro-action">{site.submit} →</button>
          </form>}
        </section>
        {faq}
      </>}
      </fieldset>
    </main>
    {interactive && <DemoGuide id={sample.id}/>}
    <footer className="px-6 py-7 text-sm">{site.name} · Independent design concept. {site.notice}</footer>
  </div>;
}
