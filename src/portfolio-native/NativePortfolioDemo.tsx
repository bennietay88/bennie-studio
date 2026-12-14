import {Helmet} from "react-helmet-async";
import {Link,Navigate,useParams} from "react-router-dom";
import {WORK_SAMPLES} from "../lib/unifiedPortfolioStudies";
import {DEMO_PAGES,isActiveDemo} from "./data/flagshipSelection";
import {WebsiteDemo} from "./components/WebsiteDemo";
import {NativePortfolioProvider,useDemoContent} from "./hooks/portfolioSiteContext";
function DemoBody(){const {slug,view}=useParams();const sample=WORK_SAMPLES.find(s=>s.id===slug);const content=useDemoContent(slug||"");
 if(!sample)return <Navigate to="/portfolio" replace/>;
 if(!isActiveDemo(sample.id)||content?.visible===false)return <Navigate to={"/portfolio/studies/"+sample.id} replace/>;
 if(view&&!DEMO_PAGES[sample.id]?.includes(view))return <Navigate to={"/portfolio/demo/"+sample.id} replace/>;
 return <div className="standalone-demo min-h-dvh w-full overflow-x-clip" data-testid="standalone-demo"><Helmet><title>{sample.title} | Interactive Design Demonstration</title><meta name="robots" content="noindex,follow"/><meta name="description" content="Independent interactive website concept. No real transactions."/><link rel="canonical" href={"https://app.bennietay.com/portfolio/demo/"+sample.id}/></Helmet><aside aria-label="Portfolio demo controls" className="brand-public flex flex-wrap items-center justify-between gap-4 border-b px-4 py-3 text-xs"><Link className="underline" to={"/portfolio/studies/"+sample.id}>← Bennie Studio / Website study</Link><span>Independent concept · no real transactions</span><div className="flex flex-wrap gap-4"><Link className="underline" to="/custom-websites">Custom website</Link><Link className="underline" to="/pricing">Managed website</Link><Link className="underline" to="/book-demo?source=portfolio">Discuss a project</Link></div></aside><WebsiteDemo key={sample.id} sample={sample} interactive/></div>;
}
export default function NativePortfolioDemo(){return <NativePortfolioProvider><DemoBody/></NativePortfolioProvider>;}
