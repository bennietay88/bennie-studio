import {LocalSeoHealth} from "./components/SuperAdmin/LocalSeoHealth";
import {LocalCommandCenter} from "./components/SuperAdmin/LocalCommandCenter";
import {LocalSalesSprint} from "./components/SuperAdmin/LocalSalesSprint";
import {LocalSalesOperating} from "./components/SuperAdmin/LocalSalesOperating";
import {LocalSalesTaskManager} from "./components/SuperAdmin/LocalSalesTaskManager";
import {LocalCustomerInbox} from "./components/SuperAdmin/LocalCustomerInbox";
import {LayoutDashboard,ClipboardCheck,Inbox,Users,Mail,Search,CalendarClock,FileText,BarChart3,Monitor,Workflow,History,Settings,ExternalLink,LogOut,PanelLeftClose,PanelLeftOpen} from "lucide-react";
import {LocalAdvancedStudio} from "./components/SuperAdmin/LocalAdvancedStudio";
import {LocalReportingTools} from "./components/SuperAdmin/LocalReportingTools";
import {LocalOperationsCenter} from "./components/SuperAdmin/LocalOperationsCenter";
import {LocalCampaignPerformancePanel} from "./components/SuperAdmin/LocalCampaignPerformancePanel";
import {LocalCampaignAutomationPanel} from "./components/SuperAdmin/LocalCampaignAutomationPanel";
import React,{Suspense,useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter,Link,Route,Routes,Navigate,useLocation} from "react-router-dom";
import {Toaster} from "sonner";
import {AuthProvider,useAuth} from "./contexts/AuthContext";
import {ErrorBoundary} from "./components/ErrorBoundary";
import {supabase} from "./lib/supabase";
import {Button} from "./components/ui/button";
import "./index.css";
import {normalizeLocalRecords,type LocalRecord,type LocalRecordKind} from "./lib/localOutreachRecords";

const Prospects=React.lazy(()=>import("./components/SuperAdmin/ProspectExplorer").then(m=>({default:m.ProspectExplorer})));
const Templates=React.lazy(()=>import("./components/SuperAdmin/ProspectEmailTemplateEditor").then(m=>({default:m.ProspectEmailTemplateEditor})));
const Composer=React.lazy(()=>import("./components/SuperAdmin/OutreachLab").then(m=>({default:m.OutreachLab})));
const navGroups=[
 {label:"Workspace",items:[{to:"/admin/local_home",label:"90-day sales sprint",icon:LayoutDashboard},{to:"/admin/local_command",label:"Command center",icon:Monitor}]},
 {label:"Customers",items:[{to:"/admin/local_customers",label:"Forms & review requests",icon:ClipboardCheck},{to:"/admin/local_inbox",label:"Prospect replies",icon:Inbox}]},
 {label:"Prospects",items:[{to:"/admin/prospect_explorer",label:"Prospects & imports",icon:Users},{to:"/admin/outreach_lab",label:"Compose outreach",icon:Mail},{to:"/admin/local_advanced",label:"Research & tools",icon:Search}]},
 {label:"Sales",items:[{to:"/admin/local_sales_operating",label:"Sales operating system",icon:Workflow},{to:"/admin/overdue_followups",label:"Task manager",icon:CalendarClock},{to:"/admin/local_reports",label:"Proposals & reports",icon:FileText}]},
 {label:"Performance",items:[{to:"/admin/local_performance",label:"Campaign performance",icon:BarChart3},{to:"/admin/local_seo_health",label:"SEO Health Centre",icon:Search}]},
 {label:"System",items:[{to:"/admin/local_operations",label:"Local processing",icon:Monitor},{to:"/admin/local_automation",label:"Campaign automation",icon:Workflow},{to:"/admin/email_templates",label:"Email templates",icon:FileText},{to:"/admin/local_history",label:"Delivery history",icon:History},{to:"/admin/local_queue",label:"Execution queue",icon:Settings}]}
];
async function request(url:string,body?:unknown){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again.");
 const response=await fetch(url,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw Error(data?.error||"Request unavailable.");
 return data;
}
function Queue(){
 const [status,setStatus]=useState<any>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(""),[include,setInclude]=useState(false),[result,setResult]=useState<any>(null);
 async function load(){setBusy(true);setError("");try{setStatus(await request("/api/local-outreach/status"));}catch(e){setError(e instanceof Error?e.message:"Unavailable.");setStatus(null);}finally{setBusy(false);}}
 useEffect(()=>{void load();},[]);
 async function run(){if(confirm!=="PROCESS APPROVED EMAILS")return;setBusy(true);setError("");setResult(null);try{setResult(await request("/api/local-outreach/run",{confirm,includeApproved:include}));setStatus(await request("/api/local-outreach/status"));}catch(e){setError(e instanceof Error?e.message:"Execution unavailable.");}finally{setBusy(false);setConfirm("");}}
 return <section className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-semibold">Local outreach dashboard</h1><p className="text-sm text-muted-foreground">Shared Supabase database · automatic follow-ups use separately enabled local campaign controls</p></div><Button variant="outline" onClick={()=>void load()} disabled={busy}>Refresh</Button></div>
 {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
 <div className="grid gap-3 sm:grid-cols-3">{[["Execution mode",status?.mode||"Unavailable"],["Provider configuration",status?.providerConfigured?"Configured (not delivery-tested)":"Not verified"],["Worker",busy||status?.running?"Busy":"Idle"]].map(([k,v])=><div key={k} className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{k}</p><p className="mt-2 font-semibold">{v}</p></div>)}</div>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{["queued","processing","submitted","failed","cancelled"].map(k=><div key={k} className="rounded-xl border bg-card p-4"><p className="text-xs capitalize text-muted-foreground">{k}</p><p className="text-2xl font-bold">{status?.queue?.counts?.[k]??"—"}</p></div>)}</div>
 <div className="space-y-3 rounded-xl border bg-card p-5"><h2 className="font-semibold">Process approved outreach</h2><p className="text-sm text-muted-foreground">Up to five direct requests per run. Never automatically retry uncertain provider outcomes. Local mode must be activated separately after deployment and queue verification.</p><label className="flex gap-2 text-sm"><input type="checkbox" checked={include} onChange={e=>setInclude(e.target.checked)}/> Include up to five previously approved, due prospect-only messages</label><label className="block text-sm">Type PROCESS APPROVED EMAILS<input className="mt-1 block w-full rounded-md border bg-background p-2" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><Button disabled={busy||status?.mode!=="local"||!status?.providerConfigured||confirm!=="PROCESS APPROVED EMAILS"} onClick={()=>void run()}>Process next batch locally</Button>{result&&<p role="status" className="text-sm">Direct requests: {result.direct?.submitted??0} submitted, {result.direct?.failed??0} failed. Approved queue: {result.approved?.sent??0} sent. Local CPU: {result.localCpuMs} ms.</p>}</div>
 <div className="overflow-x-auto rounded-xl border bg-card p-4"><h2 className="mb-3 font-semibold">Recent local requests</h2><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Prospect</th><th>Status</th><th>Created</th><th>Result</th></tr></thead><tbody>{(status?.queue?.recent||[]).map((r:any)=><tr className="border-t" key={r.request_id}><td className="p-2"><Link className="underline" to={"/admin/prospect_explorer?prospect="+r.prospect_id}>Open prospect</Link></td><td>{r.status}</td><td>{new Date(r.created_at).toLocaleString()}</td><td>{r.error_code||"—"}</td></tr>)}</tbody></table><p className="mt-3 text-xs text-muted-foreground">Queued is not sent. Processing or failed requests may require receipt reconciliation.</p></div>
 </section>;
}
function RecordList({kind}:{kind:LocalRecordKind}){
 const [rows,setRows]=useState<LocalRecord[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(true);
 const generation=React.useRef(0);
 async function load(){
  const current=++generation.current;
  setBusy(true);setError("");setRows([]);
  try{
   let raw:unknown;
   if(kind==="inbox"){
    const payload=await request("/api/admin/sales-inbox");raw=payload.conversations;
   }else{
    const query=kind==="followups"?supabase.from("sales_tasks").select("id,prospect_id,title,status,due_at,priority,task_type").not("prospect_id","is",null).eq("status","open").order("due_at",{ascending:true}).limit(100):supabase.from("sales_messages").select("id,prospect_id,subject,status,delivery_state,provider_accepted_at,delivery_confirmed_at,error,created_at").eq("direction","outbound").eq("channel","email").not("prospect_id","is",null).order("created_at",{ascending:false}).limit(150);
    const {data,error}=await query;if(error)throw Error("Could not read shared CRM records.");raw=data;
   }
   const records=normalizeLocalRecords(kind,raw);
   if(current===generation.current)setRows(records);
  }catch(e){if(current===generation.current){setError(e instanceof Error?e.message:"Unavailable");setRows([]);}}
  finally{if(current===generation.current)setBusy(false);}
 }
 useEffect(()=>{void load();return()=>{generation.current++;};},[kind]);
 return <section className="space-y-4"><div className="flex justify-between gap-3"><div><h1 className="text-3xl font-semibold">{kind==="followups"?"Follow-up work queue":kind==="inbox"?"Prospect inbox":"Delivery history"}</h1><p className="text-sm text-muted-foreground">Read current shared records; open the prospect to review, compose and approve.</p></div><Button variant="outline" onClick={()=>void load()} disabled={busy}>Refresh</Button></div>{error&&<p role="alert" className="text-red-600">{error}</p>}{busy&&<p>Loading…</p>}{!busy&&!error&&!rows.length&&<p>No matching records.</p>}<div className="space-y-2">{rows.map(r=><article key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4"><div className="min-w-0 flex-1"><p className="font-semibold break-words">{r.title}</p><p className="text-sm text-muted-foreground">{r.detail}</p>{r.body&&<p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.body}</p>}{r.error&&<p className="text-sm break-words text-red-600">{r.error}</p>}</div>{r.prospectId&&<Link className="rounded-md border px-3 py-2 text-sm" to={"/admin/prospect_explorer?prospect="+encodeURIComponent(r.prospectId)}>Review prospect</Link>}</article>)}</div></section>;
}
function Workspace(){
 const auth=useAuth(),location=useLocation();const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[navOpen,setNavOpen]=useState(false);
 if(auth.loading||!auth.isAuthReady)return <main className="p-8">Checking session…</main>;
 if(!auth.user)return <main className="mx-auto max-w-md space-y-4 p-8"><h1 className="text-3xl font-bold">Bennie Outreach Workspace</h1><p className="text-sm text-muted-foreground">Sign in with your existing active owner account. No new account or database.</p><form className="space-y-3" onSubmit={e=>{e.preventDefault();void auth.signInWithEmail(email,password);setPassword("");}}><label className="block text-sm">Email<input className="mt-1 block w-full rounded-md border bg-background p-2" autoComplete="username" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block text-sm">Password<input className="mt-1 block w-full rounded-md border bg-background p-2" autoComplete="current-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{auth.error&&<p role="alert" className="text-sm text-red-600">{auth.error}</p>}<Button disabled={auth.isSigningIn} type="submit">Sign in</Button></form></main>;
 if(auth.profile?.role!=="super_admin"||auth.profile?.status!=="active")return <main className="p-8"><p>Active owner account required.</p><Button onClick={()=>void auth.logout()}>Sign out</Button></main>;
 const current=navGroups.flatMap(g=>g.items).find(i=>i.to===location.pathname);
 return <div className="min-h-screen bg-slate-50/80 text-foreground dark:bg-background"><header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur"><div className="flex h-16 items-center justify-between gap-3 px-4 lg:px-6"><div className="flex min-w-0 items-center gap-3"><button type="button" aria-label={navOpen?"Close navigation":"Open navigation"} aria-expanded={navOpen} onClick={()=>setNavOpen(x=>!x)} className="rounded-lg border p-2 lg:hidden">{navOpen?<PanelLeftClose className="h-5 w-5"/>:<PanelLeftOpen className="h-5 w-5"/>}</button><Link to="/admin/local_home" className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">B</span><span className="min-w-0"><span className="block truncate text-sm font-bold">Bennie Studio</span><span className="block text-[11px] text-muted-foreground">Local operations</span></span></Link><span className="hidden border-l pl-4 text-sm text-muted-foreground sm:block">{current?.label||"Command center"}</span></div><div className="flex shrink-0 items-center gap-2"><span className="hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs text-muted-foreground md:inline-flex"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Local session</span><a href="https://app.bennietay.com/admin/sales_home" target="_blank" rel="noreferrer" className="hidden items-center gap-1 rounded-md border px-3 py-2 text-xs font-medium sm:inline-flex">Online studio <ExternalLink className="h-3 w-3"/></a><Button variant="ghost" size="sm" onClick={()=>void auth.logout()}><LogOut className="mr-1 h-4 w-4"/>Sign out</Button></div></div></header><div className="mx-auto grid max-w-[1900px] lg:grid-cols-[248px_minmax(0,1fr)]"><aside className={(navOpen?"block":"hidden")+" border-b bg-card lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:border-b-0 lg:border-r"}><nav aria-label="Local workspace" className="space-y-5 p-3 lg:p-4">{navGroups.map(g=><div key={g.label}><p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p><div className="space-y-0.5">{g.items.map(item=>{const active=location.pathname===item.to;const Icon=item.icon;return <Link key={item.to} to={item.to} aria-current={active?"page":undefined} onClick={()=>setNavOpen(false)} className={"flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition "+(active?"bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200":"text-muted-foreground hover:bg-muted hover:text-foreground")}><Icon className="h-4 w-4 shrink-0"/><span>{item.label}</span></Link>;})}</div></div>)}<div className="rounded-lg border p-3 text-xs leading-relaxed text-muted-foreground">Shared customer records stay online. Internal jobs run locally when enabled.</div></nav></aside><main className="min-w-0 p-4 sm:p-6 lg:p-8"><Suspense fallback={<p>Loading workspace…</p>}><Routes><Route path="/admin/local_home" element={<LocalSalesSprint/>}/><Route path="/admin/local_sales_operating" element={<LocalSalesOperating/>}/><Route path="/admin/local_command" element={<LocalCommandCenter/>}/><Route path="/admin/local_customers" element={<LocalCustomerInbox/>}/><Route path="/admin/inbound_leads" element={<Navigate to="/admin/local_customers" replace/>}/><Route path="/admin/local_operations" element={<LocalOperationsCenter/>}/><Route path="/admin/local_reports" element={<LocalReportingTools/>}/><Route path="/admin/local_advanced" element={<LocalAdvancedStudio/>}/><Route path="/admin/local_queue" element={<Queue/>}/><Route path="/admin/local_automation" element={<LocalCampaignAutomationPanel/>}/><Route path="/admin/local_seo_health" element={<LocalSeoHealth/>}/><Route path="/admin/local_performance" element={<LocalCampaignPerformancePanel/>}/><Route path="/admin/prospect_explorer" element={<Prospects key={location.search}/>}/><Route path="/admin/email_templates" element={<Templates/>}/><Route path="/admin/outreach_lab" element={<Composer/>}/><Route path="/admin/overdue_followups" element={<LocalSalesTaskManager key={location.search} focusedId={new URLSearchParams(location.search).get("task")||""} onUpdated={()=>{}}/>}/><Route path="/admin/local_inbox" element={<RecordList key="inbox" kind="inbox"/>}/><Route path="/admin/local_history" element={<RecordList key="history" kind="history"/>}/><Route path="*" element={<Navigate to="/admin/local_home" replace/>}/></Routes></Suspense></main></div></div>;
}
createRoot(document.getElementById("root")!).render(<ErrorBoundary><BrowserRouter><AuthProvider><Workspace/><Toaster richColors/></AuthProvider></BrowserRouter></ErrorBoundary>);
