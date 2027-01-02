import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronUp } from "lucide-react";
import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import { demoPhoto } from "../data/demoPhotos";
import { trackEvent } from "../utils/analytics";

type FeaturedProps = {
  sample: WorkSample;
  view: string;
  hero: ReactNode;
  interactive: boolean;
  onNavigate: (page: string) => void;
};

type ProjectCard = {
  id: string;
  title: string;
  category: string;
  description: string;
  image: string;
  details: string;
};

const architectureProjects: ProjectCard[] = [
  {
    id: "courtyard",
    title: "A house around a courtyard",
    category: "Residential",
    description: "A quieter relationship between shared space, daylight and the garden.",
    image: demoPhoto("interior"),
    details: "The concept explores how a central courtyard can organise daily movement, bring daylight into the home and create a more private outdoor room.",
  },
  {
    id: "kitchen",
    title: "A kitchen for everyday life",
    category: "Interiors",
    description: "Natural materials, clear circulation and a practical centre for the home.",
    image: demoPhoto("interior-kitchen"),
    details: "The interior direction focuses on durable finishes, useful storage and a layout that connects preparation, dining and the rest of the home.",
  },
  {
    id: "retreat",
    title: "A place to slow down",
    category: "Hospitality",
    description: "A calm guest environment shaped around arrival, comfort and light.",
    image: demoPhoto("property-1"),
    details: "The hospitality concept considers the first impression, the guest journey and the small practical details that make a space easy to use.",
  },
];

const creativeProjects: ProjectCard[] = [
  {
    id: "identity",
    title: "Bloom & Root / Identity",
    category: "Brand",
    description: "A recognisable visual system with a clear voice and practical rules.",
    image: "/images/portfolio/bloom-and-root-florist.webp",
    details: "An identity direction brings together positioning, typography, colour, image treatment and a flexible layout system. The exercise shows how the pieces work together across touchpoints.",
  },
  {
    id: "digital",
    title: "Vaultcloud / Product site",
    category: "Digital",
    description: "A portfolio and service structure that makes the work easier to explore.",
    image: "/images/portfolio/vaultcloud-saas.webp",
    details: "The digital direction connects a concise introduction to selected work, service information and a useful enquiry path without making visitors dig for the essentials.",
  },
  {
    id: "campaign",
    title: "Peak / Launch campaign",
    category: "Campaign",
    description: "A flexible visual idea designed to carry across multiple formats.",
    image: "/images/portfolio/peak-performance-studio.webp",
    details: "The campaign direction uses one strong visual idea, a consistent message hierarchy and modular layouts that can adapt to landing pages and social placements.",
  },
];

const careOptions = [
  {
    name: "Everyday mobility",
    detail: "A starting point for people who want to understand movement concerns and discuss practical goals for daily activities.",
    next: "A first conversation can help clarify the concern, relevant history and whether an assessment is appropriate.",
  },
  {
    name: "Sports recovery",
    detail: "An information pathway for active people exploring support after training-related or sports-related concerns.",
    next: "A qualified practitioner can discuss the activity, symptoms and suitable assessment before recommending a plan.",
  },
  {
    name: "Post-injury support",
    detail: "A guide to the questions people may have when considering a return to movement after an injury.",
    next: "The next step depends on the individual situation and a clinician's assessment. This concept does not provide a diagnosis or treatment advice.",
  },
];

function SectionTitle({ eyebrow, title, copy, dark = false }: { eyebrow?: string; title: string; copy?: string; dark?: boolean }) {
  return (
    <div className="max-w-3xl">
      {eyebrow && <p className={"text-xs font-bold uppercase tracking-[.16em] " + (dark ? "text-white/85" : "text-slate-700")}>{eyebrow}</p>}
      <h2 className={"mt-3 text-3xl font-semibold leading-tight tracking-[-.04em] sm:text-4xl " + (dark ? "text-white" : "text-slate-900")}>{title}</h2>
      {copy && <p className={"mt-3 max-w-2xl leading-7 " + (dark ? "text-white/85" : "text-slate-600")}>{copy}</p>}
    </div>
  );
}

function ProjectGrid({
  projects,
  categories,
  dark = false,
  interactive,
}: {
  projects: ProjectCard[];
  categories: string[];
  dark?: boolean;
  interactive: boolean;
}) {
  const [category, setCategory] = useState("All");
  const [selected, setSelected] = useState<string | null>(null);
  const visible = category === "All" ? projects : projects.filter((project) => project.category === category);
  const active = projects.find((project) => project.id === selected);
  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-2" aria-label="Filter projects">
        {["All", ...categories].map((item) => (
          <button key={item} type="button" disabled={!interactive} aria-pressed={category === item} onClick={() => { setCategory(item); setSelected(null); }}
            className={"min-h-10 border px-4 py-2 text-sm font-medium transition " + (category === item ? (dark ? "border-[#b7ff5a] bg-[#b7ff5a] text-[#20162d]" : "border-[#292821] bg-[#292821] text-white") : (dark ? "border-white/30 text-white hover:bg-white/10" : "border-slate-300 text-slate-700 hover:bg-slate-100"))}>
            {item}
          </button>
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {visible.map((project) => (
          <article key={project.id} className={"overflow-hidden border " + (dark ? "border-white/15 bg-white/5" : "border-slate-200 bg-white")}>
            <img src={project.image} alt="" className={dark ? "aspect-[8/5] w-full object-contain" : "aspect-[4/3] w-full object-cover"} loading="lazy"/>
            <div className="p-5">
              <p className={"text-xs font-semibold uppercase tracking-[.12em] " + (dark ? "text-[#b7ff5a]" : "text-slate-700")}>{project.category}</p>
              <h3 className={"mt-2 text-xl font-semibold " + (dark ? "text-white" : "text-slate-900")}>{project.title}</h3>
              <p className={"mt-2 min-h-[3.2rem] text-sm leading-6 " + (dark ? "text-white/85" : "text-slate-600")}>{project.description}</p>
              <button type="button" disabled={!interactive} onClick={() => setSelected(selected === project.id ? null : project.id)}
                className={"mt-4 inline-flex items-center gap-2 text-sm font-semibold " + (dark ? "text-[#b7ff5a]" : "text-[#244db8]")}>
                {selected === project.id ? "Close details" : "Explore this direction"} <ArrowUpRight size={15}/>
              </button>
            </div>
          </article>
        ))}
      </div>
      {active && (
        <div className={"mt-5 grid gap-4 border p-5 sm:grid-cols-[1fr_auto] sm:items-center " + (dark ? "border-white/20 bg-[#30243f] text-white" : "border-slate-200 bg-slate-50 text-slate-800")} role="region" aria-label={active.title + " details"}>
          <div><p className="text-xs font-semibold uppercase tracking-wider opacity-60">Design notes</p><h3 className="mt-1 text-lg font-semibold">{active.title}</h3><p className="mt-2 max-w-3xl text-sm leading-6 opacity-80">{active.details}</p></div>
          <Check size={22} aria-hidden="true" className={dark ? "text-[#b7ff5a]" : "text-emerald-700"}/>
        </div>
      )}
      <p className={"mt-4 text-xs " + (dark ? "text-white/85" : "text-slate-700")}>Illustrative design directions. These are not commissioned client projects.</p>
    </div>
  );
}

function EnquiryPreview({ sample, mode, interactive }: { sample: WorkSample; mode: "architecture" | "physio" | "creative"; interactive: boolean }) {
  const config = {
    architecture: {
      firstLabel: "What are you planning?",
      firstOptions: ["A new home", "A renovation", "An interior project", "A hospitality space"],
      secondLabel: "Where are you in the process?",
      secondOptions: ["Just exploring", "Developing ideas", "Ready to discuss a brief"],
      noteLabel: "A little about the space",
      notePlaceholder: "For example, the type of space and what you want it to do.",
      action: "Preview project enquiry",
    },
    physio: {
      firstLabel: "What would you like to discuss?",
      firstOptions: ["Everyday mobility", "Sports recovery", "Post-injury support", "Not sure yet"],
      secondLabel: "What would be useful next?",
      secondOptions: ["Understand the first visit", "Discuss an assessment", "Ask a general question"],
      noteLabel: "Optional context",
      notePlaceholder: "Share a general note. Please do not include private medical information.",
      action: "Preview appointment enquiry",
    },
    creative: {
      firstLabel: "What do you need help with?",
      firstOptions: ["Brand strategy", "Digital experience", "Campaign direction", "A broader creative brief"],
      secondLabel: "Project stage",
      secondOptions: ["Early thinking", "Defined brief", "Ready to start"],
      noteLabel: "A little about the brief",
      notePlaceholder: "What are you trying to communicate or change?",
      action: "Preview project enquiry",
    },
  }[mode];
  const [first, setFirst] = useState(config.firstOptions[0]);
  const [second, setSecond] = useState(config.secondOptions[0]);
  const [note, setNote] = useState("");
  const [complete, setComplete] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!interactive) return;
    setComplete(true);
    trackEvent("demo_brief_preview", { project: sample.id, action: "completed" });
  };
  return (
    <div className="grid gap-7 lg:grid-cols-[.8fr_1.2fr]">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.16em] ">A sample enquiry</p>
        <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight">A clear brief makes a useful first conversation.</h2>
        <p className="mt-3 text-sm leading-7 ">Try the form to see how a visitor could describe what they need. This is a local preview only: nothing is sent, saved or booked.</p>
      </div>
      {complete ? (
        <div className="border border-emerald-200 bg-emerald-50 p-6 text-emerald-950" role="status">
          <div className="flex items-center gap-2 text-sm font-semibold"><Check size={18}/> Enquiry preview ready</div>
          <h3 className="mt-4 text-2xl font-semibold">Your sample summary</h3>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-emerald-800/70">{config.firstLabel}</dt><dd className="mt-1 font-semibold">{first}</dd></div>
            <div><dt className="text-emerald-800/70">{config.secondLabel}</dt><dd className="mt-1 font-semibold">{second}</dd></div>
          </dl>
          {note && <p className="mt-4 border-t border-emerald-200 pt-4 text-sm leading-6">{note}</p>}
          <p className="mt-5 text-xs text-emerald-800">Nothing has been submitted or stored. You can change your choices and preview again.</p>
          <button type="button" onClick={() => setComplete(false)} className="mt-5 border border-emerald-800 px-4 py-2 text-sm font-semibold">Edit preview</button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4 border border-slate-200 bg-slate-50 text-slate-900 p-5 sm:p-7">
          <label className="grid gap-2 text-sm font-semibold">{config.firstLabel}
            <select disabled={!interactive} value={first} onChange={(event) => setFirst(event.target.value)} className="min-h-12 border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900">{config.firstOptions.map((item) => <option key={item}>{item}</option>)}</select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{config.secondLabel}
            <select disabled={!interactive} value={second} onChange={(event) => setSecond(event.target.value)} className="min-h-12 border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900">{config.secondOptions.map((item) => <option key={item}>{item}</option>)}</select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{config.noteLabel}
            <textarea disabled={!interactive} value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={400} placeholder={config.notePlaceholder} className="border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900"/>
          </label>
          <button disabled={!interactive} type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 bg-[#17232e] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{config.action} <ArrowRight size={16}/></button>
        </form>
      )}
    </div>
  );
}

export function isFeaturedConcept(id: string) {
  return id === "form-and-field-architecture" || id === "solace-physiotherapy" || id === "arcana-creative-agency";
}

export function FeaturedConceptPages({ sample, view, hero, interactive, onNavigate }: FeaturedProps) {
  const [selectedCare, setSelectedCare] = useState(careOptions[0].name);
  const [activeProcessStep, setActiveProcessStep] = useState(-1);
  const [activeFaqIndex, setActiveFaqIndex] = useState(-1);
  const activeProjectIndex = activeProcessStep >= 0 ? activeProcessStep : 0;
  const isArchitecture = sample.id === "form-and-field-architecture";
  const isPhysio = sample.id === "solace-physiotherapy";
  const isCreative = sample.id === "arcana-creative-agency";
  const dark = isCreative;
  const theme = isArchitecture
    ? { page: "bg-[#fbfaf7] text-[#302e29]", panel: "bg-[#f3f0e8]", muted: "text-[#655f56]", accent: "text-[#786b58]", button: "bg-[#302e29] text-white" }
    : isPhysio
      ? { page: "bg-[#f8fbf8] text-[#214b45]", panel: "bg-[#eff6f1]", muted: "text-[#56746d]", accent: "text-[#395447]", button: "bg-[#285d55] text-white" }
      : { page: "bg-[#20162d] text-[#f3edff]", panel: "bg-[#30243f]", muted: "text-white/85", accent: "text-[#b7ff5a]", button: "bg-[#b7ff5a] text-[#20162d]" };
  const projectCards = isArchitecture ? architectureProjects : creativeProjects;
  const categories = isArchitecture ? ["Residential", "Interiors", "Hospitality"] : ["Brand", "Digital", "Campaign"];
  const services = isArchitecture
    ? ["Architecture", "Interior concepts", "Spatial planning"]
    : isCreative
      ? ["Brand strategy", "Digital identity", "Campaign direction"]
      : ["Initial assessment", "Sports recovery", "Mobility care"];
  const pageTitle = isArchitecture ? "Form & Field" : isPhysio ? "Solace Physio" : "Arcana Creative";

  const homeSections = (
    <>
      {isArchitecture && (
        <>
          <section className="mx-auto max-w-7xl px-5 py-16 sm:px-10 sm:py-20">
            <div className="flex flex-wrap items-end justify-between gap-5">
              <SectionTitle eyebrow="Selected projects" title="Spaces shaped around everyday life." copy="A small selection of illustrative directions, each exploring a different kind of place."/>
              <button type="button" disabled={!interactive} onClick={() => onNavigate("projects")} className="inline-flex items-center gap-2 border-b border-current pb-2 text-sm font-semibold">View projects <ArrowUpRight size={16}/></button>
            </div>
            <div className="mt-8"><ProjectGrid projects={architectureProjects} categories={categories} interactive={interactive}/></div>
          </section>
          <section className="bg-[#f3f0e8] px-5 py-16 sm:px-10 sm:py-20"><div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[.7fr_1.3fr]"><SectionTitle eyebrow="How we work" title="A thoughtful process, from first sketch to finished space."/><div className="grid gap-5 sm:grid-cols-3">{[["01","Understand the brief","Start with how the space needs to work."],["02","Develop the direction","Explore layout, material and light."],["03","Resolve the details","Bring the chosen direction into a clear plan."]].map(([n,title,copy])=><article key={n} className="border-t border-[#302e29]/25 pt-4"><span className="text-xs text-[#786b58]">{n}</span><h3 className="mt-3 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#655f56]">{copy}</p></article>)}</div></div></section>
        </>
      )}
      {isPhysio && (
        <>
          <section className="mx-auto max-w-7xl px-5 py-16 sm:px-10 sm:py-20">
            <SectionTitle eyebrow="Care pathways" title="Find the information that matters to you." copy="Explore a few common reasons someone might want to speak with a physiotherapy clinic. Individual care depends on a qualified assessment."/>
            <div className="mt-8 grid gap-4 md:grid-cols-3">{careOptions.map((item) => <button type="button" key={item.name} disabled={!interactive} onClick={() => { setSelectedCare(item.name); onNavigate("care"); }} className="border border-[#d4e4d8] bg-white p-6 text-left transition hover:border-[#7ea99b]"><span className="text-xs font-semibold uppercase tracking-wider text-[#395447]">Care area</span><h3 className="mt-3 text-xl font-semibold">{item.name}</h3><p className="mt-3 text-sm leading-6 text-[#56746d]">{item.detail}</p><span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#285d55]">Explore this area <ArrowRight size={15}/></span></button>)}</div>
          </section>
          <section className="bg-[#eff6f1] px-5 py-16 sm:px-10 sm:py-20"><div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1fr_1fr] md:items-center"><div><SectionTitle eyebrow="Your first visit" title="Know what to expect." copy="A clear explanation of the first appointment can make it easier to decide what to ask and what information to bring."/></div><ol className="grid gap-4">{[["01","Talk through your goals"],["02","Discuss an assessment"],["03","Agree the next step"]].map(([n,title])=><li key={n} className="flex gap-4 border-b border-[#c9ddd1] pb-4"><span className="text-sm text-[#395447]">{n}</span><strong className="font-semibold">{title}</strong></li>)}</ol></div><div className="mx-auto mt-8 max-w-7xl"><button type="button" disabled={!interactive} onClick={() => onNavigate("first-visit")} className="inline-flex items-center gap-2 border-b border-[#285d55] pb-2 text-sm font-semibold text-[#285d55]">Read about a first visit <ArrowUpRight size={16}/></button></div></section>
        </>
      )}
      {isCreative && (
        <>
          <section className="mx-auto max-w-7xl px-5 py-16 sm:px-10 sm:py-20">
            <div className="flex flex-wrap items-end justify-between gap-5"><SectionTitle dark eyebrow="Selected directions" title="Ideas with a reason to exist." copy="A few illustrative creative directions to show how the studio's work could be presented."/><button type="button" disabled={!interactive} onClick={() => onNavigate("work")} className="inline-flex items-center gap-2 border-b border-[#b7ff5a] pb-2 text-sm font-semibold text-[#b7ff5a]">View selected work <ArrowUpRight size={16}/></button></div>
            <div className="mt-8"><ProjectGrid projects={creativeProjects} categories={categories} interactive={interactive} dark/></div>
          </section>
          <section className="border-y border-white/10 bg-[#30243f] px-5 py-16 sm:px-10 sm:py-20"><div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[.7fr_1.3fr]"><SectionTitle eyebrow="Capabilities" title="Strategy, design and digital experience." dark/><div className="grid gap-4 sm:grid-cols-3">{["Brand strategy","Digital identity","Campaign direction"].map((item) => <article key={item} className="border-t border-white/25 pt-4"><h3 className="font-semibold text-white">{item}</h3><p className="mt-2 text-sm leading-6 text-white/85">A clear idea, expressed consistently across the places people meet a brand.</p></article>)}</div></div></section>
        </>
      )}
      <section className={"px-5 py-12 sm:px-10 " + (isCreative ? "bg-[#20162d]" : isPhysio ? "bg-white" : "bg-[#fbfaf7]")}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 border-t border-current/15 pt-8">
          <div><p className={"text-xs font-bold uppercase tracking-[.16em] " + theme.accent}>Have a project in mind?</p><h2 className="mt-2 text-2xl font-semibold">{isArchitecture ? "Let's talk about your space." : isPhysio ? "Plan a first conversation." : "Let's make something meaningful."}</h2></div>
          <button type="button" disabled={!interactive} onClick={() => onNavigate("contact")} className={"inline-flex min-h-12 items-center gap-2 px-5 py-3 text-sm font-semibold " + theme.button}>Get in touch <ArrowUpRight size={16}/></button>
        </div>
      </section>
    </>
  );

  let pageContent: ReactNode;
  if (view === "home") {
    pageContent = <>{hero}{homeSections}</>;
  } else if ((isArchitecture && view === "projects") || (isCreative && view === "work")) {
    pageContent = (
      <section className={"px-5 py-12 sm:px-10 sm:py-16 " + theme.page}>
        <div className="mx-auto max-w-7xl"><SectionTitle dark={isCreative} eyebrow={isArchitecture ? "Architecture & place" : "Creative work"} title={isArchitecture ? "Selected projects." : "Selected work."} copy={isArchitecture ? "Explore a range of illustrative spaces and the thinking behind each direction." : "Browse example directions across brand, digital and campaign work."}/>
          <div className="mt-9"><ProjectGrid projects={projectCards} categories={categories} interactive={interactive} dark={dark}/></div>
          <div className="mt-10 border-t border-current/20 pt-7"><button type="button" disabled={!interactive} onClick={() => onNavigate(isArchitecture ? "approach" : "capabilities")} className={"inline-flex items-center gap-2 text-sm font-semibold " + theme.accent}>Next: {isArchitecture ? "Our approach" : "Capabilities"} <ArrowRight size={16}/></button></div>
        </div>
      </section>
    );
  } else if ((isArchitecture && view === "approach") || (isCreative && view === "capabilities")) {
    const entries = isArchitecture
      ? [["Understand the place","Start with the people, context and practical needs that shape the brief."],["Explore the possibilities","Develop layout, material and spatial ideas that respond to the brief."],["Resolve the direction","Bring the selected approach into a clearer set of decisions and next steps."]]
      : [["Brand strategy","Positioning, audience, message and a clear creative brief."],["Digital identity","A visual system, page structure and useful digital touchpoints."],["Campaign direction","A central idea and adaptable creative across the campaign." ]];
    pageContent = (
      <section className={"px-5 py-12 sm:px-10 sm:py-16 " + theme.page}>
        <div className="mx-auto grid max-w-7xl gap-9 lg:grid-cols-[.8fr_1.2fr]">
          <SectionTitle eyebrow={isArchitecture ? "Our approach" : "Capabilities"} title={isArchitecture ? "Good decisions start with a good brief." : "From the first idea to the final experience."} copy={isArchitecture ? "A clear process gives each design decision a reason and keeps the project grounded in how the space will be used." : "A connected set of services, organised around the problem the work needs to solve."} dark={dark}/>
          <div className="grid gap-3">{entries.map(([title,copy],index)=><button type="button" key={title} disabled={!interactive} onClick={() => setActiveProcessStep(index)} aria-expanded={activeProcessStep===index} className={"border p-5 text-left " + (activeProcessStep===index ? (dark ? "border-[#b7ff5a] bg-[#30243f]" : "border-slate-500 bg-white") : "border-current/20 bg-transparent")}><span className={"text-xs " + theme.accent}>0{index+1}</span><span className="mt-2 flex items-center justify-between gap-3 text-lg font-semibold">{title}{activeProcessStep===index?<ChevronUp size={17}/>:<ChevronDown size={17}/>}</span>{activeProcessStep===index&&<p className={"mt-3 text-sm leading-7 " + theme.muted}>{copy}</p>}</button>)}</div>
        </div>
        <section className="mx-auto mt-14 grid max-w-7xl items-center gap-9 border-t border-current/25 pt-12 md:grid-cols-2" aria-live="polite">
          <img className="aspect-[8/5] w-full object-cover" alt={projectCards[activeProjectIndex].title} src={projectCards[activeProjectIndex].image}/>
          <div>
            <SectionTitle dark={dark} eyebrow={isCreative ? "In practice" : "Project notes"}
              title={projectCards[activeProjectIndex].title}
              copy={isCreative ? [
                "For a florist, the most useful starting point was the occasion. We paired a soft wordmark with short, personal messages that carry through to the gift card.",
                "We turned an abstract workflow into a sequence visitors can follow, from a new request to the final approval. The interface itself became the main illustration.",
                "One invitation anchors the launch across posters and the trial page. Bold type and a single bright colour help people recognise the offer when they move from the gym to their phone."
              ][activeProjectIndex] : projectCards[activeProjectIndex].details}/>
            <button type="button" disabled={!interactive} className={"mt-6 px-5 py-3 font-semibold " + theme.button} onClick={()=>onNavigate("contact")}>
              {isCreative ? "Start a project" : "Discuss your site"} ↗
            </button>
          </div>
        </section>
      </section>
    );
  } else if (isPhysio && view === "care") {
    const selected = careOptions.find((item) => item.name === selectedCare) || careOptions[0];
    pageContent = (
      <section className="bg-[#f8fbf8] px-5 py-12 text-[#214b45] sm:px-10 sm:py-16">
        <div className="mx-auto max-w-7xl"><SectionTitle eyebrow="Care and recovery" title="Explore care pathways." copy="Select an area to see how the information could be organised. Individual decisions should always be discussed with a qualified healthcare professional."/>
          <div className="mt-9 grid gap-8 lg:grid-cols-[.8fr_1.2fr]">
            <div className="grid gap-2">{careOptions.map((item) => <button key={item.name} type="button" disabled={!interactive} onClick={() => setSelectedCare(item.name)} aria-pressed={selectedCare===item.name} className={"flex items-center justify-between gap-3 border p-4 text-left " + (selectedCare===item.name?"border-[#285d55] bg-[#e7f1e9]":"border-[#d4e4d8] bg-white")}><span className="font-semibold">{item.name}</span><ArrowRight size={16}/></button>)}</div>
            <article className="border border-[#d4e4d8] bg-white p-6 sm:p-8"><p className="text-xs font-bold uppercase tracking-wider text-[#395447]">Selected area</p><h2 className="mt-3 text-3xl font-semibold">{selected.name}</h2><p className="mt-4 leading-7 text-[#56746d]">{selected.detail}</p><div className="mt-6 border-t border-[#d4e4d8] pt-5"><h3 className="font-semibold">A useful next step</h3><p className="mt-2 text-sm leading-7 text-[#56746d]">{selected.next}</p></div><button type="button" disabled={!interactive} onClick={() => onNavigate("contact")} className="mt-6 inline-flex min-h-11 items-center gap-2 bg-[#285d55] px-5 py-3 text-sm font-semibold text-white">Discuss a first visit <ArrowUpRight size={15}/></button></article>
          </div>
          <p className="mt-8 text-xs text-[#56746d]">This demonstration is informational and does not diagnose, recommend or provide treatment.</p>
        </div>
      </section>
    );
  } else if (isPhysio && view === "first-visit") {
    const faqs = [
      ["What should I bring?","You can bring relevant notes, previous reports or questions you would like to discuss. The clinic can confirm what is useful for a particular appointment."],
      ["What happens at the first appointment?","The practitioner can explain the assessment process, discuss your goals and answer questions before you decide on any next step."],
      ["Will I receive a plan?","Any recommendations depend on the individual assessment and should be explained by the treating professional."],
    ];
    pageContent = <section className="bg-[#eff6f1] px-5 py-12 text-[#214b45] sm:px-10 sm:py-16"><div className="mx-auto grid max-w-7xl gap-9 lg:grid-cols-[.8fr_1.2fr]"><div><SectionTitle eyebrow="Your first visit" title="Know what to expect." copy="A simple overview helps visitors prepare questions and understand what the first conversation may involve."/><button type="button" disabled={!interactive} onClick={()=>onNavigate("contact")} className="mt-7 inline-flex min-h-11 items-center gap-2 bg-[#285d55] px-5 py-3 text-sm font-semibold text-white">Preview an appointment enquiry <ArrowUpRight size={15}/></button></div><div><ol className="grid gap-4">{[["01","Talk through your goals","Share what you would like help understanding."],["02","Discuss an assessment","The clinician explains what an assessment may involve."],["03","Agree a suitable next step","Discuss options and ask any questions before deciding."]].map(([n,title,copy])=><li key={n} className="border-b border-[#c9ddd1] pb-5"><span className="text-xs text-[#395447]">{n}</span><h3 className="mt-2 text-xl font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#56746d]">{copy}</p></li>)}</ol><div className="mt-8 border-t border-[#c9ddd1] pt-6"><h2 className="text-xl font-semibold">Common questions</h2>{faqs.map(([question,answer],index)=><button type="button" key={question} disabled={!interactive} onClick={()=>setActiveFaqIndex(activeFaqIndex===index?-1:index)} aria-expanded={activeFaqIndex===index} className="block w-full border-b border-[#c9ddd1] py-4 text-left"><span className="flex items-center justify-between gap-3 font-semibold">{question}{activeFaqIndex===index?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</span>{activeFaqIndex===index&&<span className="mt-3 block text-sm leading-6 text-[#56746d]">{answer}</span>}</button>)}</div></div></div></section>;
  } else if (isPhysio && view === "practitioners") {
    pageContent = <section className="bg-[#f8fbf8] px-5 py-12 text-[#214b45] sm:px-10 sm:py-16"><div className="mx-auto max-w-7xl"><SectionTitle eyebrow="The care team" title="Care starts with listening." copy="Use this section to introduce the actual clinicians, their areas of practice and the information patients need to make an informed choice."/><div className="mt-9 grid gap-4 md:grid-cols-3">{[["Practitioner profile","Name, verified qualifications and current registration details."],["Areas of practice","The services and patient groups the clinician is qualified to support."],["How to prepare","What a new patient may want to know before arranging a first visit."]].map(([title,copy])=><article key={title} className="border border-[#d4e4d8] bg-white p-6"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 text-sm leading-7 text-[#56746d]">{copy}</p></article>)}</div><p className="mt-6 text-xs text-[#56746d]">No practitioner names, credentials or clinical outcomes are invented in this concept.</p></div></section>;
  } else if (isArchitecture && view === "studio") {
    pageContent = <section className="bg-[#fbfaf7] px-5 py-12 text-[#302e29] sm:px-10 sm:py-16"><div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[.8fr_1.2fr]"><SectionTitle eyebrow="The studio" title="A considered approach to the places we make." copy="A studio profile is more useful when it explains how the practice thinks, works and makes decisions."/><div className="grid gap-5 sm:grid-cols-2">{[["Context","Understand the site, people and everyday requirements."],["Light and material","Explore how materials and natural light shape the experience."],["Function","Make movement and practical use part of the design from the beginning."],["Detail","Resolve the small decisions that make the whole feel considered."]].map(([title,copy])=><article key={title} className="border-t border-[#302e29]/25 pt-4"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#655f56]">{copy}</p></article>)}</div></div></section>;
  } else if (isCreative && view === "studio") {
    pageContent = <section className="bg-[#20162d] px-5 py-12 text-[#f3edff] sm:px-10 sm:py-16"><div className="mx-auto max-w-7xl"><SectionTitle eyebrow="The studio" title="Curiosity first. Clarity in the work." copy="We bring designers, writers and clients together around one brief. Here’s how we decide what belongs in the work." dark/><div className="mt-9 grid gap-4 md:grid-cols-3">{[["Listen closely","Understand the audience, context and business problem before choosing a visual direction."],["Make a clear point","Build one recognisable idea instead of adding decoration for its own sake."],["Make it useful","Create a system that can work across the website, brand and campaign touchpoints."]].map(([title,copy])=><article key={title} className="border-t border-white/25 pt-5"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 text-sm leading-7 text-white/85">{copy}</p></article>)}</div></div></section>;
  } else if (view === "contact") {
    pageContent = <section className={"px-5 py-12 sm:px-10 sm:py-16 " + (isPhysio ? "bg-[#f8fbf8]" : isCreative ? "bg-[#20162d]" : "bg-[#fbfaf7]")}><div className="mx-auto max-w-7xl"><EnquiryPreview sample={sample} mode={isArchitecture ? "architecture" : isPhysio ? "physio" : "creative"} interactive={interactive}/></div></section>;
  } else {
    pageContent = <section className={"px-5 py-12 sm:px-10 sm:py-16 " + theme.page}><div className="mx-auto max-w-7xl"><SectionTitle title="Explore the concept" copy="Select a page from the navigation to explore the rest of this website direction." dark={dark}/></div></section>;
  }

  return <div className={theme.page}>{pageContent}</div>;
}
