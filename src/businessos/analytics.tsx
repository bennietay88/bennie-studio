import {useEffect,useState,type ReactNode} from "react";
import {BusinessOSLink as Link,businessOSFetch as fetch} from "./client";
import {ArrowLeft,RefreshCw,TrendingUp} from "lucide-react";
import {sessionRate} from "../lib/trafficAnalytics";

type TrafficRow={sessions:number;lead_sessions:number;source?:string;landing_page?:string};
type Report={business:string;source:string;days:number;asOf:string;totals:{sessions:number;pageviews:number;lead_sessions:number;checkout_sessions:number;paid_sessions:number|null};sources:TrafficRow[];landingPages:TrafficRow[]};
const fmt=(v:number|null)=>v===null?"Unavailable":v.toLocaleString("en-MY");
const pct=(a:number|null,b:number)=>{const rate=a===null?null:sessionRate(a,b);return rate===null?"—":rate.toFixed(1)+"%";};

function TrafficTable({title,rows,field}:{title:string;rows:TrafficRow[];field:"source"|"landing_page"}){
 return <section className="bos-card"><h2>{title}</h2>{!rows.length?<p>No recorded sessions in this period.</p>:<div style={{overflowX:"auto"}}><table className="bos-table"><thead><tr><th>{field==="source"?"Source":"Landing page"}</th><th>Sessions</th><th>Lead sessions</th><th>Lead rate</th></tr></thead><tbody>{rows.map(row=><tr key={row[field]}><td>{row[field]}</td><td>{fmt(row.sessions)}</td><td>{fmt(row.lead_sessions)}</td><td>{pct(row.lead_sessions,row.sessions)}</td></tr>)}</tbody></table></div>}</section>;
}
function Metric({label,value}:{label:string;value:ReactNode}){return <div className="bos-card"><small>{label}</small><strong className="bos-number">{value}</strong></div>;}
export default function AnalyticsWorkspace(){
 const [days,setDays]=useState(30);
 const [version,setVersion]=useState(0);
 const [data,setData]=useState<Report|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  async function load(){
   try{
    const response=await fetch("/api/businessos/analytics?days="+days,{cache:"no-store",signal:controller.signal});
    if(response.status===403){window.location.replace("/admin");return;}
    const json=await response.json() as Report & {error?:string};
    if(!response.ok)throw new Error(json.error||"Analytics unavailable.");
    if(!controller.signal.aborted){setData(json);setError("");}
   }catch(e){if(!controller.signal.aborted){setData(null);setError(e instanceof Error?e.message:"Analytics unavailable.");}}
  }
  void load();return()=>controller.abort();
 },[days,version]);
 const report=data?.days===days?data:null;
 const t=report?.totals;
 return <div className="bos-main"><header className="bos-topbar"><Link href="/businessos" className="bos-secondary"><ArrowLeft size={15}/> Business OS</Link><strong>Traffic intelligence</strong><button className="bos-secondary" onClick={()=>{setData(null);setError("");setVersion(v=>v+1);}}><RefreshCw size={15}/> Refresh</button></header><div className="bos-content">
  <div className="bos-heading"><div><p className="bos-kicker">BOS-05 / ACQUISITION ANALYTICS</p><h1>Where does your traffic come from?</h1><p>Bennie Studio recorded website sessions and conversion events. No fabricated portfolio totals.</p></div><div className="bos-actions">{[7,30,90].map(d=><button key={d} className={days===d?"bos-primary":"bos-secondary"} aria-pressed={days===d} onClick={()=>{setDays(d);setError("");}}>{d} days</button>)}</div></div>
  {error&&<p className="bos-error" role="alert">{error}</p>}{!report&&!error&&<p role="status">Loading recorded metrics…</p>}
  {t&&<>
   <div className="bos-metrics"><Metric label="Sessions" value={fmt(t.sessions)}/><Metric label="Page views" value={fmt(t.pageviews)}/><Metric label="Lead sessions" value={fmt(t.lead_sessions)}/><Metric label="Session-to-lead rate" value={pct(t.lead_sessions,t.sessions)}/></div>
   <div className="bos-metrics"><Metric label="Checkout-start sessions" value={fmt(t.checkout_sessions)}/><Metric label="Session-to-checkout-start rate" value={pct(t.checkout_sessions,t.sessions)}/><Metric label="Paid-session attribution" value={fmt(t.paid_sessions)}/><Metric label="Window" value={days+"d"}/></div>
   <section className="bos-card"><h2><TrendingUp size={17} style={{display:"inline",verticalAlign:"middle"}}/> Acquisition review</h2><p>{t.sessions===0?"No page-view sessions were recorded. Check tracking coverage before diagnosing a traffic problem.":t.lead_sessions===0?"Recorded visitors have not produced a same-window lead event. Verify enquiry tracking and review landing pages, offers and calls to action.":"Review the sources and landing pages below. Prioritise channels that yield relevant enquiries and verify lead quality before expanding spending."}</p><p>These are deterministic, same-window session observations, not AI forecasts or a cohort conversion funnel. A checkout start records intent, not a completed purchase. Paid-session attribution is unavailable (not zero); use reconciled payment and finance records to confirm actual sales. Only sessions with a recorded page view enter the rate denominator.</p></section>
   <TrafficTable title="Top acquisition sources" rows={report.sources} field="source"/><TrafficTable title="Top landing pages" rows={report.landingPages} field="landing_page"/>
   <small>Source: {report.source}. Rolling {days}-day window, first recorded page-view attribution. Top 20 rows per table. As of {new Date(report.asOf).toLocaleString("en-MY",{timeZone:"Asia/Kuala_Lumpur"})} MYT.</small>
  </>}
  <section className="bos-card"><h2>Other business data</h2><p>Bennie Resources, TheNamedNest, KDP, ESSPACE, personal brand and consumer affiliate channels still require authorised connectors or report imports. Missing data is not zero performance.</p><p>Financial totals and cross-business comparisons are withheld until data coverage and reporting units are verified.</p></section>
 </div></div>;
}
