import React,{useCallback,useEffect,useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {Activity,ArrowRight,ArrowUpRight,BookOpen,BriefcaseBusiness,CheckCircle2,RefreshCw,Users,Wallet} from "lucide-react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";

type CustomerSummary={all:number|null;awaiting:number|null;reviews:number|null;pending:number|null;followups:number|null;replies:number|null;reconciliation:number|null;unlinked:number|null;prospectFollowups:number|null;localQueued:number|null;localFailed:number|null;checkedAt:string};
type ResourceView={store:{snapshots:any[];tasks:any[]};campaigns:any[];plan:any;search:any;hybrid?:{connected:boolean}};
type RevenueToday={finance?:{net:number|null;gross:number|null;cost:number|null;basis:string};actions?:Array<{title:string;why:string;href:string}>;status?:Array<{title:string;state:string;detail:string}>};
type Counts={prospects:number|null;projects:number|null;leads:number|null};
type OverviewData={customers:CustomerSummary|null;resources:ResourceView|null;revenue:RevenueToday|null;counts:Counts;errors:string[]};

async function localGet<T>(path:string,token:string):Promise<T>{
 const response=await fetch(path,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw new Error(data?.error||"Local data unavailable.");
 return data as T;
}
async function countRows(query:PromiseLike<{count:number|null;error:any}>):Promise<number>{
 const result=await query;
 if(result.error)throw new Error("A Studio count could not be verified.");
 if(typeof result.count!=="number")throw new Error("A Studio count was not returned.");
 return result.count;
}
const numberLabel=(v:number|null|undefined)=>typeof v==="number"?v.toLocaleString("en-MY"):"—";
const money=(v:number|null|undefined,currency="USD")=>typeof v==="number"?new Intl.NumberFormat("en-MY",{style:"currency",currency,maximumFractionDigits:2}).format(v):"Not recorded";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"long",day:"numeric"}).format(new Date());

function Metric({label,value,detail,icon:Icon,href}:{label:string;value:string;detail:string;icon:React.ElementType;href:string}){
 return <Link to={href} className="group border border-[#d8dbe1] bg-white p-4 transition hover:border-[#1741ed] hover:shadow-sm"><div className="flex items-start justify-between gap-2"><span className="text-sm text-muted-foreground">{label}</span><Icon className="h-4 w-4 text-indigo-600"/></div><p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p><span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">Open <ArrowUpRight className="h-3.5 w-3.5"/></span></Link>;
}
function SectionCard({title,description,href,children}:{title:string;description:string;href:string;children:React.ReactNode}){
 return <section className="border border-[#d8dbe1] bg-white"><header className="flex flex-wrap items-start justify-between gap-3 border-b p-5"><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p></div><Link to={href} className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600">Open <ArrowRight className="h-4 w-4"/></Link></header><div className="p-5">{children}</div></section>;
}

export function LocalBusinessOverview(){
 const [data,setData]=useState<OverviewData|null>(null);
 const [loading,setLoading]=useState(true);
 const [refreshing,setRefreshing]=useState(false);
 const [error,setError]=useState("");
 const refresh=useCallback(async()=>{
  setRefreshing(true);setError("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw new Error("Your owner session has expired. Sign in again.");
   const token=session.access_token;
   const results=await Promise.allSettled([
    localGet<CustomerSummary>("/api/local-workspace/summary",token),
    localGet<ResourceView>("/api/local-workspace/resources-management",token),
    localGet<RevenueToday>("/api/local-workspace/revenue-os?view=today&business=all",token),
    countRows(supabase.from("prospects").select("id",{count:"exact",head:true}).is("outreach_exhausted_at",null)),
    countRows(supabase.from("projects").select("id",{count:"exact",head:true}).not("status","in",'("cancelled","paused")')),
    countRows(supabase.from("leads").select("id",{count:"exact",head:true}).not("status","in",'("spam","lost")'))
   ]);
   const errors:string[]=[];
   const value=<T,>(index:number):T|null=>{const result=results[index];if(result.status==="fulfilled")return result.value as T;errors.push(result.reason instanceof Error?result.reason.message:"A data source could not be verified.");return null;};
   setData({customers:value<CustomerSummary>(0),resources:value<ResourceView>(1),revenue:value<RevenueToday>(2),counts:{prospects:value<number>(3),projects:value<number>(4),leads:value<number>(5)},errors});
   if(errors.length)setError("Some figures could not be verified. Missing values are shown as unavailable, not zero.");
  }catch(e){setError(e instanceof Error?e.message:"Overall summary could not be loaded.");setData(null);}
  finally{setLoading(false);setRefreshing(false);}
 },[]);
 useEffect(()=>{void refresh();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh();},60000);return()=>window.clearInterval(timer);},[refresh]);
 const resourcePlan=data?.resources?.plan;
 const recentSnapshot=data?.resources?.store?.snapshots?.find(s=>s.period===resourcePlan?.period)||data?.resources?.store?.snapshots?.[0];
 const currentContribution=resourcePlan?.snapshotFresh?resourcePlan?.recordedContributionUsd:null;
 const campaignCounts=useMemo(()=>{const list=data?.resources?.campaigns||[];return {total:list.length,approved:list.filter(x=>x.status==="approved").length,published:list.filter(x=>x.status==="published_recorded").length};},[data?.resources?.campaigns]);
 const actions=useMemo(()=>{
  const studio=data?.customers;
  const rows:Array<{title:string;detail:string;href:string;kind:"studio"|"resources"}>=[];
  if(studio?.awaiting)rows.push({title:"Respond to Studio enquiries",detail:studio.awaiting+" customer(s) still need a first response.",href:"/admin/studio/customers",kind:"studio"});
  if(studio?.replies)rows.push({title:"Review Studio replies",detail:studio.replies+" prospect/customer replies are awaiting review.",href:"/admin/studio/inbox",kind:"studio"});
  if(studio?.followups||studio?.prospectFollowups)rows.push({title:"Work through Studio follow-ups",detail:(studio.followups||0)+(studio.prospectFollowups||0)+" follow-up task(s) are due.",href:"/admin/studio/followups",kind:"studio"});
  for(const item of (resourcePlan?.actions||[]).slice(0,3))rows.push({title:item.title,detail:item.detail,href:"/admin/resources",kind:"resources"});
  return rows.slice(0,7);
 },[data?.customers,resourcePlan?.actions]);
 return <section className="mx-auto max-w-[1480px] space-y-7 bg-[#f8f8f5] p-3 text-[#15191f] sm:p-6">
  <header className="grid gap-5 border-b border-[#d8dbe1] pb-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end"><div><p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#1741ed]">Bennie Studio · Portfolio</p><h1 className="mt-3 max-w-4xl text-4xl font-semibold leading-[1.02] tracking-[-.045em] sm:text-5xl">A clearer view of the work behind the business.</h1><p className="mt-3 text-sm text-slate-600">{today()} · One view of Bennie Studio and Bennie Resources.</p><div className="mt-5 flex flex-wrap gap-2"><Link to="/admin/studio/website" className="inline-flex min-h-11 items-center bg-[#1741ed] px-5 text-sm font-semibold text-white hover:bg-[#102fae]">Manage website & portfolio <ArrowUpRight className="ml-2 h-4 w-4"/></Link><a href="https://app.bennietay.com/portfolio" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center border border-[#15191f] px-5 text-sm font-semibold text-[#15191f] hover:bg-white">View live portfolio <ArrowUpRight className="ml-2 h-4 w-4"/></a></div></div><Button variant="outline" disabled={refreshing} onClick={()=>void refresh()} className="rounded-[2px] border-[#15191f] bg-transparent text-[#15191f]"><RefreshCw className={"mr-2 h-4 w-4 "+(refreshing?"animate-spin":"")}/>Refresh data</Button></header>
  {error&&<p role="status" className="rounded-[2px] border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <Metric label="Studio prospects" value={loading?"…":numberLabel(data?.counts.prospects)} detail="Active prospect records" icon={Users} href="/admin/studio/prospects"/>
   <Metric label="Studio customer enquiries" value={loading?"…":numberLabel(data?.customers?.awaiting)} detail="Awaiting first personal response" icon={Activity} href="/admin/studio/customers"/>
   <Metric label="Resources recorded orders" value={loading?"…":numberLabel(resourcePlan?.snapshotFresh?resourcePlan.orders:null)} detail={resourcePlan?.snapshotFresh?"From the latest verified monthly report":"No fresh financial snapshot"} icon={BookOpen} href="/admin/resources"/>
   <Metric label="Resources publication URLs recorded" value={loading?"…":numberLabel(campaignCounts.published)} detail={campaignCounts.total?campaignCounts.total+" local campaign records; links are manually recorded":"No local campaign register yet"} icon={CheckCircle2} href="/admin/resources"/>
  </div>
  <div className="grid gap-5 xl:grid-cols-2">
   <SectionCard title="Bennie Studio" description="Website service, prospect acquisition, CRM, customer delivery and operations." href="/admin/studio">
    <div className="grid grid-cols-2 gap-3">
     <Link to="/admin/studio/prospects" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Active prospects</p><p className="mt-1 text-2xl font-semibold tabular-nums">{loading?"…":numberLabel(data?.counts.prospects)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open prospects →</span></Link>
     <Link to="/admin/studio/customers" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Customer records</p><p className="mt-1 text-2xl font-semibold tabular-nums">{loading?"…":numberLabel(data?.customers?.all)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open customers →</span></Link>
     <Link to="/admin/projects" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Projects in progress</p><p className="mt-1 text-2xl font-semibold tabular-nums">{loading?"…":numberLabel(data?.counts.projects)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open projects →</span></Link>
     <Link to="/admin/studio/followups" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Due follow-ups</p><p className="mt-1 text-2xl font-semibold tabular-nums">{loading?"…":numberLabel(data?.customers?.followups===null||data?.customers?.prospectFollowups===null?null:(data?.customers?.followups||0)+(data?.customers?.prospectFollowups||0))}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open follow-ups →</span></Link>
    </div>
    <div className="mt-4 flex flex-wrap gap-2"><Link to="/admin/studio/crm" className="rounded-[2px] border px-3 py-2 text-sm font-medium hover:bg-[#f1f3f6]">Open CRM</Link><Link to="/admin/studio/prospects" className="rounded-[2px] border px-3 py-2 text-sm font-medium hover:bg-[#f1f3f6]">Manage prospects</Link><Link to="/admin/studio/outreach" className="rounded-[2px] border px-3 py-2 text-sm font-medium hover:bg-[#f1f3f6]">Open outreach</Link></div>
   </SectionCard>
   <SectionCard title="Bennie Resources" description="Locally managed campaigns, work queue, search evidence and financial reporting." href="/admin/resources">
    <div className="grid grid-cols-2 gap-3">
     <Link to="/admin/resources" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Recorded contribution</p><p className="mt-1 text-xl font-semibold tabular-nums">{money(currentContribution)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open revenue →</span></Link>
     <Link to="/admin/resources?tab=campaigns" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Approved for review</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberLabel(campaignCounts.approved)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open campaigns →</span></Link>
     <Link to="/admin/resources?tab=tasks" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Local tasks</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberLabel(data?.resources?.store?.tasks?.filter(t=>t.status!=="done").length)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open tasks →</span></Link>
     <Link to="/admin/resources?tab=search" className="rounded-[2px] bg-white p-3 transition hover:bg-[#f1f3f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><p className="text-xs text-muted-foreground">Search opportunities</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberLabel(data?.resources?.search?.rows?.length)}</p><span className="mt-2 block text-xs font-semibold text-indigo-600">Open search insights →</span></Link>
    </div>
    <p className="mt-4 text-xs text-muted-foreground">{recentSnapshot?.generatedAt?"Latest financial evidence: "+new Date(recentSnapshot.generatedAt).toLocaleString("en-MY"):"No financial snapshot recorded yet."} · Public checkout and delivery remain on the Resources service.</p>
    <div className="mt-4 flex flex-wrap gap-2"><Link to="/admin/resources?tab=campaigns" className="rounded-[2px] border px-3 py-2 text-sm font-medium hover:bg-[#f1f3f6]">Campaigns</Link><Link to="/admin/resources?tab=tasks" className="rounded-[2px] border px-3 py-2 text-sm font-medium hover:bg-[#f1f3f6]">Local work queue</Link><Link to="/admin/resources?tab=search" className="rounded-[2px] border px-3 py-2 text-sm font-medium hover:bg-[#f1f3f6]">Search insights</Link></div>
   </SectionCard>
  </div>
  <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
   <SectionCard title="Next actions across both businesses" description="Items from local customer records and the Resources operating plan." href="/admin/local_home">
    {loading?<p className="text-sm text-muted-foreground">Loading actions…</p>:actions.length?<div className="divide-y">{actions.map((item,i)=><Link key={item.kind+"-"+i} to={item.href} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><span className={"mt-0.5 rounded-[2px] p-2 "+(item.kind==="studio"?"bg-indigo-50 text-indigo-700":"bg-amber-50 text-amber-700")}>{item.kind==="studio"?<BriefcaseBusiness className="h-4 w-4"/>:<BookOpen className="h-4 w-4"/>}</span><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.title}</span><span className="mt-1 block text-xs text-muted-foreground">{item.detail}</span></span><ArrowRight className="mt-1 h-4 w-4 text-muted-foreground"/></Link>)}</div>:<p className="text-sm text-muted-foreground">No due actions were returned. Confirm the data sources are current before treating this as a clear queue.</p>}
   </SectionCard>
   <SectionCard title="Financial picture" description="Only reconciled local journal entries and verified Resources snapshots are shown." href="/admin/studio/reports">
    <div className="flex items-start gap-3"><span className="rounded-[2px] bg-muted p-3"><Wallet className="h-5 w-5 text-indigo-600"/></span><div><p className="text-sm font-semibold">Combined reconciled net</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(data?.revenue?.finance?.net)}</p><p className="mt-1 text-xs text-muted-foreground">{data?.revenue?.finance?.basis||"No reconciled combined entries in the current local journal."}</p></div></div>
    <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-[2px] bg-white p-3"><p className="text-xs text-muted-foreground">Reconciled gross</p><p className="mt-1 font-semibold tabular-nums">{money(data?.revenue?.finance?.gross)}</p></div><div className="rounded-[2px] bg-white p-3"><p className="text-xs text-muted-foreground">Reconciled costs</p><p className="mt-1 font-semibold tabular-nums">{money(data?.revenue?.finance?.cost)}</p></div></div>
    <p className="mt-3 text-xs text-muted-foreground">This consolidated net is not a cash balance, tax report or replacement for provider statements.</p>
   </SectionCard>
  </div>
  <p className="text-xs text-muted-foreground">A dash means that the source did not provide a verified number. The overall summary never converts unavailable data into zero.</p>
 </section>;
}
