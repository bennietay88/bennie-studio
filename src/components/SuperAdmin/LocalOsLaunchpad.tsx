import React from "react";
import {Link} from "react-router-dom";
import {Activity,ArrowUpRight,BookOpen,BriefcaseBusiness,ChartNoAxesCombined,ClipboardList,Compass,FileText,Inbox,Layers3,Mail,Monitor,Package,Search,Settings,Target,Users,Workflow} from "lucide-react";

type LaunchLink={to:string;title:string;detail:string;icon:React.ElementType;tag?:string};
function LinkCard({item}:{item:LaunchLink}){
 const Icon=item.icon;
 return <Link to={item.to} className="group flex min-w-0 items-start gap-3 rounded-xl border bg-card p-4 transition hover:border-indigo-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"><Icon className="h-5 w-5"/></span>
  <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">{item.title}{item.tag&&<span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{item.tag}</span>}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{item.detail}</span></span>
  <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-indigo-600"/>
 </Link>;
}
function LaunchSection({title,description,items}:{title:string;description:string;items:LaunchLink[]}){
 return <section className="space-y-3"><div><h2 className="text-base font-semibold">{title}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(item=><LinkCard key={item.to} item={item}/>)}</div></section>;
}
export function LocalMarketingOS(){
 return <div className="mx-auto max-w-[1480px] space-y-7">
  <header className="rounded-2xl border bg-card p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Bennie Command Centre · Marketing OS</p><div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Marketing & customer acquisition</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">One workspace for finding demand, qualifying prospects, following up, and distributing Bennie Resources offers. Open the tool you need below; each tool keeps its existing data source and permissions.</p></div><span className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground">Private owner workspace</span></div></header>
  <LaunchSection title="Find demand" description="Discover opportunities and qualify businesses before contacting them." items={[
   {to:"/admin/studio/project-discovery",title:"Project Discovery",detail:"Search permitted public sources, review matches and move suitable opportunities into the Studio pipeline.",icon:Compass},
   {to:"/admin/studio/prospects",title:"Prospect Explorer",detail:"Research, qualify, segment and manage Studio prospects.",icon:Users},
   {to:"/admin/studio/crm",title:"Unified CRM",detail:"Review the existing shared Studio customer and prospect records.",icon:Layers3}
  ]}/>
  <LaunchSection title="Convert interest" description="Turn qualified demand into personal conversations and a clear next step." items={[
   {to:"/admin/studio/outreach",title:"Outreach workbench",detail:"Prepare, review and approve outreach messages before sending.",icon:Mail},
   {to:"/admin/studio/customers",title:"Customer enquiries",detail:"Review incoming service enquiries and respond to customers.",icon:Inbox},
   {to:"/admin/studio/automation",title:"Follow-up automation",detail:"Inspect the live sequence controls, reply safeguards and scheduled follow-ups.",icon:Workflow},
   {to:"/admin/studio/followups",title:"Follow-up queue",detail:"Work through due prospect and customer follow-up tasks.",icon:Activity}
  ]}/>
  <LaunchSection title="Distribute and improve offers" description="Prepare campaign material and measure evidence without confusing draft approval with publication." items={[
   {to:"/admin/studio/campaigns",title:"Studio campaign performance",detail:"Review recorded Studio campaign activity and delivery results.",icon:ChartNoAxesCombined},
   {to:"/admin/resources?tab=campaigns",title:"Resources campaigns",detail:"Edit and approve local campaign drafts, publish manually, then record the actual post URL.",icon:BookOpen},
   {to:"/admin/resources?tab=search",title:"Resources search evidence",detail:"Import Google Search Console CSV exports and review search opportunities.",icon:Search},
   {to:"/admin/resources?tab=acquisition",title:"Resources demand research",detail:"Run local public-source searches and manage scheduled research watches.",icon:Target}
  ]}/>
 </div>;
}
export function LocalBusinessOS(){
 return <div className="mx-auto max-w-[1480px] space-y-7">
  <header className="rounded-2xl border bg-card p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Bennie Command Centre · Business OS</p><div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Business operations & control</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">A management view across Bennie Studio and Bennie Resources. Financial figures remain evidence-based; local planning records, shared CRM data and hosted website settings are identified in their own workspaces.</p></div><span className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground">Private owner workspace</span></div></header>
  <LaunchSection title="Portfolio & financial control" description="Start with the combined view, then inspect the source records behind each figure." items={[
   {to:"/admin/local_home",title:"Portfolio overview",detail:"Compare Studio and Resources activity, current actions and verified financial evidence.",icon:BriefcaseBusiness},
   {to:"/admin/studio/reports",title:"Reports & proposals",detail:"Build business reports, proposals and owner exports from current records.",icon:FileText},
   {to:"/admin/resources?tab=finance",title:"Resources financial evidence",detail:"Review imported read-only financial snapshots and their freshness.",icon:ChartNoAxesCombined},
   {to:"/admin/resources?tab=business",title:"Resources business records",detail:"Manage offer economics, experiments, allocations, market evidence and operating notes.",icon:Package}
  ]}/>
  <LaunchSection title="Studio delivery & administration" description="Manage the customer lifecycle and the operational systems supporting Bennie Studio." items={[
   {to:"/admin/studio",title:"Studio sales command centre",detail:"Monitor customer response queues, follow-ups, replies and prospect work.",icon:Activity},
   {to:"/admin/studio/customers",title:"Customers & enquiries",detail:"Review, archive or soft-delete local enquiry records with confirmation.",icon:Inbox},
   {to:"/admin/studio/website",title:"Website & CMS",detail:"Open the existing owner controls for managed websites, releases and service settings.",icon:Monitor},
   {to:"/admin/studio/operations",title:"Local operations",detail:"Inspect the Mac preview worker and local processing status.",icon:Settings}
  ]}/>
  <LaunchSection title="Resources operations" description="Run the Resources planning and evidence workflow without changing the separate public website or its checkout." items={[
   {to:"/admin/resources",title:"Resources workspace",detail:"Open campaigns, tasks, demand research, records, search evidence and backups.",icon:BookOpen},
   {to:"/admin/resources?tab=tasks",title:"Resources work queue",detail:"Review local tasks and mark work complete only with an evidence reference.",icon:ClipboardList},
   {to:"/admin/resources?tab=activity",title:"Resources history & backup",detail:"Inspect local plan activity and export a backup of the private local records.",icon:FileText}
  ]}/>
 </div>;
}
