import "./lib/zodRuntime";
import {LayoutDashboard,ClipboardCheck,Inbox,Users,Mail,Search,CalendarClock,FileText,BarChart3,Monitor,Workflow,History,Settings,ExternalLink,LogOut,PanelLeftClose,PanelLeftOpen,Megaphone,BriefcaseBusiness,Building2,BookOpen,ArrowRight} from "lucide-react";
import React,{Suspense,useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter,Link,Route,Routes,Navigate,useLocation} from "react-router-dom";
import {Toaster} from "sonner";
import {AuthProvider,useAuth} from "./contexts/AuthContext";
import {ErrorBoundary} from "./components/ErrorBoundary";
import {MfaChallenge} from "./components/MfaChallenge";
import {supabase} from "./lib/supabase";
import {Button} from "./components/ui/button";
import "./index.css";
import {normalizeLocalRecords,type LocalRecord,type LocalRecordKind} from "./lib/localOutreachRecords";


const LocalCommandCenter=React.lazy(()=>import("./components/SuperAdmin/LocalCommandCenter").then(m=>({default:m.LocalCommandCenter})));
const LocalCustomerInbox=React.lazy(()=>import("./components/SuperAdmin/LocalCustomerInbox").then(m=>({default:m.LocalCustomerInbox})));
const LocalAdvancedStudio=React.lazy(()=>import("./components/SuperAdmin/LocalAdvancedStudio").then(m=>({default:m.LocalAdvancedStudio})));
const LocalReportingTools=React.lazy(()=>import("./components/SuperAdmin/LocalReportingTools").then(m=>({default:m.LocalReportingTools})));
const LocalOperationsCenter=React.lazy(()=>import("./components/SuperAdmin/LocalOperationsCenter").then(m=>({default:m.LocalOperationsCenter})));
const OwnerOperations=React.lazy(()=>import("./components/SuperAdmin/OwnerOperations").then(m=>({default:()=> <m.OwnerOperations local initialWorkspace="studio"/>})));\nconst ResourcesOperations=React.lazy(()=>import("./components/SuperAdmin/OwnerOperations").then(m=>({default:()=> <m.OwnerOperations local initialWorkspace="resources"/>})));
const LocalCampaignPerformancePanel=React.lazy(()=>import("./components/SuperAdmin/LocalCampaignPerformancePanel").then(m=>({default:m.LocalCampaignPerformancePanel})));
const LocalCampaignAutomationPanel=React.lazy(()=>import("./components/SuperAdmin/LocalCampaignAutomationPanel").then(m=>({default:m.LocalCampaignAutomationPanel})));

const Prospects=React.lazy(()=>import("./components/SuperAdmin/ProspectExplorer").then(m=>({default:m.ProspectExplorer})));
const Templates=React.lazy(()=>import("./components/SuperAdmin/ProspectEmailTemplateEditor").then(m=>({default:m.ProspectEmailTemplateEditor})));
const Composer=React.lazy(()=>import("./components/SuperAdmin/OutreachLab").then(m=>({default:m.OutreachLab})));
const navGroups=[
 {label:"Marketing OS",items:[
  {to:"/admin/marketing_os",label:"Marketing overview",icon:Megaphone},
  {to:"/admin/prospect_explorer",label:"Prospects & imports",icon:Users},
  {to:"/admin/outreach_lab",label:"Outreach",icon:Mail},
  {to:"/admin/local_advanced",label:"Research & planning",icon:Search},
  {to:"/admin/local_performance",label:"Campaign performance",icon:BarChart3},
  {to:"/admin/local_automation",label:"Campaign automation",icon:Workflow},
  {to:"/admin/local_history",label:"Delivery history",icon:History}
 ]},
 {label:"Business OS",items:[
  {to:"/admin/business_os",label:"Business overview",icon:BriefcaseBusiness},
  {to:"/admin/local_finance",label:"Finance & exports",icon:FileText},
  {to:"/admin/local_reports",label:"Proposals & reports",icon:ClipboardCheck},
  {to:"/admin/overdue_followups",label:"Follow-up tasks",icon:CalendarClock},
  {to:"/admin/local_queue",label:"Execution queue",icon:Settings},
  {to:"/admin/local_operations",label:"Local operations",icon:Monitor}
 ]},
 {label:"Bennie Studio",items:[
  {to:"/admin/studio",label:"Studio overview",icon:Building2},
  {to:"/admin/local_customers",label:"Customers & reviews",icon:ClipboardCheck},
  {to:"/admin/local_inbox",label:"Prospect replies",icon:Inbox},
  {to:"/admin/local_studio_operations",label:"Studio operations",icon:Settings}
 ]},
 {label:"Bennie Resources",items:[
  {to:"/admin/resources",label:"Resources overview",icon:BookOpen},
  {to:"/admin/local_resources_operations",label:"Resources operations",icon:Settings}
 ]},
 {label:"Workspace utilities",items:[
  {to:"/admin/email_templates",label:"Email templates",icon:FileText}
 ]}
];
type ModuleLink={to:string;label:string;description:string};
function ModuleLanding({eyebrow,title,description,links}:{eyebrow:string;title:string;description:string;links:ModuleLink[]}){
 return <section className="mx-auto max-w-[1320px] space-y-6">
  <header><p className="text-xs font-semibold uppercase tracking-[0.19em] text-indigo-600">{eyebrow}</p><h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">{description}</p></header>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{links.map(item=><Link key={item.to} to={item.to} className="group flex min-h-36 flex-col rounded-xl border bg-card p-5 transition hover:border-indigo-400 hover:shadow-sm"><span className="font-semibold">{item.label}</span><span className="mt-2 flex-1 text-sm text-muted-foreground">{item.description}</span><span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600">Open workspace <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1"/></span></Link>)}</div>
 </section>;
}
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
 useEffect(()=>{if(!auth.user||auth.profile?.role!=="super_admin"||auth.profile?.status!=="active")return;const agentId="bennie-business-os-"+crypto.randomUUID();let alive=true;let lastToken:string|null=null;const ownerOperationsHeartbeat=async()=>{try{const {data:{session}}=await supabase.auth.getSession();if(!alive||!session?.access_token)return;lastToken=session.access_token;await fetch("/api/owner-operations/agent/heartbeat",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({agentId,hostLabel:"Bennie Business OS · Local Mac",capabilities:["workspace_snapshot","catalogue_integrity_check","content_integrity_check"]})});}catch{/* Cloud fallback takes over when the Mac is offline. */}};void ownerOperationsHeartbeat();const timer=setInterval(()=>void ownerOperationsHeartbeat(),60_000);return()=>{alive=false;clearInterval(timer);if(lastToken)void fetch("/api/owner-operations/agent/unbind",{method:"POST",headers:{Authorization:"Bearer "+lastToken,"Content-Type":"application/json"},body:"{}"}).catch(()=>{});};},[auth.user?.id,auth.profile?.role,auth.profile?.status]);
 if(auth.loading||!auth.isAuthReady)return <main className="p-8">Checking session…</main>;
 if(auth.user && (auth.mfaRequired || auth.mfaError))return <MfaChallenge/>;
 if(!auth.user)return <main className="mx-auto max-w-md space-y-4 p-8"><h1 className="text-3xl font-bold">Bennie Command Centre</h1><p className="text-sm text-muted-foreground">One private admin workspace for Marketing OS, Business OS, Bennie Studio and Bennie Resources. Sign in with your existing active owner account.</p><form className="space-y-3" onSubmit={e=>{e.preventDefault();void auth.signInWithEmail(email,password);setPassword("");}}><label className="block text-sm">Email<input className="mt-1 block w-full rounded-md border bg-background p-2" autoComplete="username" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block text-sm">Password<input className="mt-1 block w-full rounded-md border bg-background p-2" autoComplete="current-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{auth.error&&<p role="alert" className="text-sm text-red-600">{auth.error}</p>}<Button disabled={auth.isSigningIn} type="submit">Sign in</Button></form></main>;
 if(auth.profile?.role!=="super_admin"||auth.profile?.status!=="active")return <main className="p-8"><p>Active owner account required.</p><Button onClick={()=>void auth.logout()}>Sign out</Button></main>;
 const current=navGroups.flatMap(g=>g.items).find(i=>i.to===location.pathname);
 return <div className="min-h-screen bg-slate-50/80 text-foreground dark:bg-background"><header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur"><div className="flex h-16 items-center justify-between gap-3 px-4 lg:px-6"><div className="flex min-w-0 items-center gap-3"><button type="button" aria-label={navOpen?"Close navigation":"Open navigation"} aria-expanded={navOpen} onClick={()=>setNavOpen(x=>!x)} className="rounded-lg border p-2 lg:hidden">{navOpen?<PanelLeftClose className="h-5 w-5"/>:<PanelLeftOpen className="h-5 w-5"/>}</button><Link to="/admin/local_home" className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">B</span><span className="min-w-0"><span className="block truncate text-sm font-bold">Bennie Command Centre</span><span className="block text-[11px] text-muted-foreground">Marketing OS · Business OS · Studio · Resources</span></span></Link><span className="hidden border-l pl-4 text-sm text-muted-foreground sm:block">{current?.label||"Command center"}</span></div><div className="flex shrink-0 items-center gap-2"><span className="hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs text-muted-foreground md:inline-flex"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Local session</span><a href="https://app.bennietay.com/admin/sales_home" target="_blank" rel="noreferrer" className="hidden items-center gap-1 rounded-md border px-3 py-2 text-xs font-medium sm:inline-flex">Hosted admin <ExternalLink className="h-3 w-3"/></a><Button variant="ghost" size="sm" onClick={()=>void auth.logout()}><LogOut className="mr-1 h-4 w-4"/>Sign out</Button></div></div></header><div className="mx-auto grid max-w-[1900px] lg:grid-cols-[248px_minmax(0,1fr)]"><aside className={(navOpen?"block":"hidden")+" border-b bg-card lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:border-b-0 lg:border-r"}><nav aria-label="Local workspace" className="space-y-5 p-3 lg:p-4">{navGroups.map(g=><div key={g.label}><p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p><div className="space-y-0.5">{g.items.map(item=>{const active=location.pathname===item.to;const Icon=item.icon;return <Link key={item.to} to={item.to} aria-current={active?"page":undefined} onClick={()=>setNavOpen(false)} className={"flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition "+(active?"bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200":"text-muted-foreground hover:bg-muted hover:text-foreground")}><Icon className="h-4 w-4 shrink-0"/><span>{item.label}</span></Link>;})}</div></div>)}<div className="rounded-lg border p-3 text-xs leading-relaxed text-muted-foreground">Shared customer records stay online. Internal jobs run locally when enabled.</div></nav></aside><main className="min-w-0 p-4 sm:p-6 lg:p-8"><Suspense fallback={<p>Loading workspace…</p>}><Routes>
 <Route path="/admin/marketing_os" element={<ModuleLanding eyebrow="Marketing OS" title="Marketing & customer acquisition" description="Find the right prospects, research their needs, prepare relevant outreach and measure campaign performance." links={[
  {to:"/admin/prospect_explorer",label:"Prospects & imports",description:"Build, import, qualify and review target businesses."},
  {to:"/admin/local_advanced",label:"Research & planning",description:"Research public websites, prepare evidence and export finance or content drafts."},
  {to:"/admin/outreach_lab",label:"Outreach",description:"Prepare and review personalised prospect introductions and follow-ups."},
  {to:"/admin/local_performance",label:"Campaign performance",description:"Review campaign outcomes and controlled experiments."},
  {to:"/admin/local_automation",label:"Campaign automation",description:"Inspect the local follow-up policy and its safeguards."}
 ]}/>}/>
 <Route path="/admin/business_os" element={<ModuleLanding eyebrow="Business OS" title="Business operations & control" description="Keep business records, finance preparation, proposals, operating tasks and local processing in one owner workspace." links={[
  {to:"/admin/local_finance",label:"Finance & exports",description:"Review recorded financial data and prepare finance exports."},
  {to:"/admin/local_reports",label:"Proposals & reports",description:"Prepare project proposals, scopes and operational reports."},
  {to:"/admin/overdue_followups",label:"Follow-up tasks",description:"Review due sales tasks and decide the next action."},
  {to:"/admin/local_operations",label:"Local processing",description:"Monitor the local worker and approved workload routing."},
  {to:"/admin/local_queue",label:"Execution queue",description:"Review the state of approved local outreach requests."}
 ]}/>}/>
 <Route path="/admin/studio" element={<ModuleLanding eyebrow="Bennie Studio" title="Website service operations" description="Manage Studio customer requests, replies, delivery preparation and Studio-owned records without opening the public website." links={[
  {to:"/admin/local_customers",label:"Customers & reviews",description:"Review customer requests, review forms and pending responses."},
  {to:"/admin/local_inbox",label:"Prospect replies",description:"Read incoming prospect conversations and prepare responses."},
  {to:"/admin/local_studio_operations",label:"Studio operations",description:"Manage Studio shared records, schedules, CMS controls and job history."},
  {to:"/admin/local_reports",label:"Proposals & reports",description:"Prepare customer scopes and proposals for review."}
 ]}/>}/>
 <Route path="/admin/resources" element={<ModuleLanding eyebrow="Bennie Resources" title="Resources & affiliate operations" description="Manage Resources-owned shared records, editorial and affiliate metadata, schedules and job history. Public Resources publishing and checkout remain in the separate Resources service." links={[
  {to:"/admin/local_resources_operations",label:"Resources operations",description:"Open the Resources workspace for records, schedules and job history."}
 ]}/>}/>
 <Route path="/admin/local_home" element={<Navigate to="/admin/marketing_os" replace/>}/><Route path="/admin/local_customers" element={<LocalCustomerInbox/>}/><Route path="/admin/inbound_leads" element={<Navigate to="/admin/local_customers" replace/>}/><Route path="/admin/local_operations" element={<LocalOperationsCenter/>}/><Route path="/admin/local_owner_operations" element={<OwnerOperations/>}/><Route path="/admin/local_studio_operations" element={<OwnerOperations/>}/><Route path="/admin/local_resources_operations" element={<ResourcesOperations/>}/><Route path="/admin/local_finance" element={<LocalAdvancedStudio/>}/><Route path="/admin/local_reports" element={<LocalReportingTools/>}/><Route path="/admin/local_advanced" element={<LocalAdvancedStudio/>}/><Route path="/admin/local_queue" element={<Queue/>}/><Route path="/admin/local_automation" element={<LocalCampaignAutomationPanel/>}/><Route path="/admin/local_performance" element={<LocalCampaignPerformancePanel/>}/><Route path="/admin/prospect_explorer" element={<Prospects key={location.search}/>}/><Route path="/admin/email_templates" element={<Templates/>}/><Route path="/admin/outreach_lab" element={<Composer/>}/><Route path="/admin/overdue_followups" element={<RecordList key="followups" kind="followups"/>}/><Route path="/admin/local_inbox" element={<RecordList key="inbox" kind="inbox"/>}/><Route path="/admin/local_history" element={<RecordList key="history" kind="history"/>}/><Route path="*" element={<Navigate to="/admin/marketing_os" replace/>}/></Routes></Suspense></main></div></div>;
}
createRoot(document.getElementById("root")!).render(<ErrorBoundary><BrowserRouter><AuthProvider><Workspace/><Toaster richColors/></AuthProvider></BrowserRouter></ErrorBoundary>);
