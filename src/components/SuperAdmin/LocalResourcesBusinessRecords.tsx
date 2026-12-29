import React,{useCallback,useEffect,useMemo,useState} from "react";
import {BookOpen,Plus,RefreshCw,Save,Trash2,ClipboardList,Target,FileText,Lightbulb,Users,Wallet,Search,BarChart3} from "lucide-react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {Textarea} from "../ui/textarea";
import {Badge} from "../ui/badge";

type Kind="allocation"|"market"|"offer"|"experiment"|"content"|"knowledge"|"watch"|"brief"|"workspaceContact"|"workspaceTask";
type Row={id:string;kind:Kind;stream:string;title:string;day:string;notes:string;source:string;[key:string]:unknown};
type Store={revision:number;rows:Row[]};
type Snapshot={store:Store;today:string;monitorEnabled:boolean;allocationChecks?:Array<{day:string;reconciled:boolean;reason:string}>;businessPlan?:{actions:Array<{id:string;kind:string;title:string;next:string;due:string}>;stale:boolean}|null};
type Field=string|boolean;
type FormState=Record<string,Field>;
const kinds:Array<{id:Kind;label:string;description:string;icon:React.ElementType}>=[
 {id:"market",label:"Market evidence",description:"Buyer demand, competitor notes, pricing evidence and objections.",icon:Search},
 {id:"offer",label:"Offer economics",description:"Model price floors, time value, fees and target margin.",icon:Wallet},
 {id:"experiment",label:"Experiments",description:"Record a channel hypothesis, sample, success measure and decision.",icon:Target},
 {id:"content",label:"Content records",description:"Keep channel-specific drafts, CTAs and publication references.",icon:FileText},
 {id:"allocation",label:"Daily allocations",description:"Record revenue, cost and hours by business for later reconciliation.",icon:BarChart3},
 {id:"knowledge",label:"Knowledge & lessons",description:"Store lessons, evidence and outcomes from Resources operations.",icon:BookOpen},
 {id:"watch",label:"Research watches",description:"Save an approved source/provider query for local monitoring.",icon:Search},
 {id:"brief",label:"Role briefs",description:"Store a role-based owner brief and mark it reviewed.",icon:ClipboardList},
 {id:"workspaceContact",label:"Operating contacts",description:"Track a resource partner or contact and its next action.",icon:Users},
 {id:"workspaceTask",label:"Business tasks",description:"Track a dated operational task with completion evidence.",icon:ClipboardList}
];
const dayNow=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const label=(v:string)=>v.replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
const str=(v:unknown)=>v===null||v===undefined?"":String(v);
const toNum=(v:Field|undefined)=>typeof v==="string"&&v.trim()?Number(v):0;
const toNullableNum=(v:Field|undefined)=>typeof v==="string"&&v.trim()?Number(v):null;
function blank(kind:Kind):FormState{return {
 id:"",kind,stream:"Bennie Resources",title:"",day:dayNow(),notes:"",source:"",
 category:"buyer demand",evidence:"",price:"",currency:"USD",
 cost:"",hours:"",hourValue:"",fee:"0",margin:"30",marketPrice:"",
 channel:"",hypothesis:"",metric:"",sample:"0",successes:"0",minimum:"20",target:"5",deadline:dayNow(),decision:"",
 cta:"",draft:"",status:"idea",publishedUrl:"",
 lesson:"",outcome:"",query:"",provider:"hn",enabled:true,
 role:"Marketing",reviewed:false,contact:"",nextDate:dayNow(),nextAction:"",
 reference:""
 };}
async function api(body?:Record<string,unknown>):Promise<any>{
 const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again to access the local Resources records.");
 const response=await fetch("/api/local-workspace/revenue-os?business=resources",{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const payload=await response.json().catch(()=>null);if(!response.ok||!payload)throw Error(payload?.error||"Resources business records unavailable.");return payload;
}
function FieldText({title,value,onChange,placeholder="",type="text"}:{title:string;value:Field|undefined;onChange:(v:string)=>void;placeholder?:string;type?:string}){
 return <label className="block text-sm font-medium">{title}<Input className="mt-1" type={type} value={str(value)} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;
}
function FieldArea({title,value,onChange,rows=4,placeholder=""}:{title:string;value:Field|undefined;onChange:(v:string)=>void;rows?:number;placeholder?:string}){
 return <label className="block text-sm font-medium">{title}<Textarea className="mt-1" rows={rows} value={str(value)} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;
}
export function LocalResourcesBusinessRecords(){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[form,setForm]=useState<FormState>(()=>blank("market")),[selected,setSelected]=useState(""),[kindFilter,setKindFilter]=useState<Kind|"all">("all");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{setBusy(true);setError("");try{const next=await api();setSnapshot(next);if(selected){const row=(next.store?.rows||[]).find((x:Row)=>x.id===selected);if(row)setForm({...blank(row.kind),...Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==="boolean"?v:str(v)]))});else{setSelected("");setForm(blank("market"));}}}catch(e){setError(e instanceof Error?e.message:"Local business records unavailable.");}finally{setLoading(false);setBusy(false);}},[selected]);
 useEffect(()=>{void refresh();},[refresh]);
 const set=(key:string,value:Field)=>setForm(old=>({...old,[key]:value}));
 const selectedKind=form.kind as Kind;
 const rows:Row[]=snapshot?.store?.rows||[];
 const filtered=useMemo(()=>rows.filter(r=>kindFilter==="all"||r.kind===kindFilter).slice().sort((a,b)=>String(b.day).localeCompare(String(a.day))||String(b.title).localeCompare(String(a.title))),[rows,kindFilter]);
 function edit(row:Row){setSelected(row.id);setForm({...blank(row.kind),...Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==="boolean"?v:str(v)]))});setNotice("");setError("");}
 function newRecord(){const k=kindFilter==="all"?"market":kindFilter;setSelected("");setForm(blank(k));setError("");setNotice("");}
 function buildRecord():Record<string,unknown>{
  const common={id:str(form.id)||crypto.randomUUID(),kind:selectedKind,stream:"Bennie Resources",title:str(form.title).trim(),day:str(form.day),notes:str(form.notes),source:str(form.source).trim()};
  switch(selectedKind){
   case "market":return {...common,category:str(form.category),evidence:str(form.evidence).trim(),price:toNullableNum(form.price),currency:str(form.currency)};
   case "offer":return {...common,cost:toNum(form.cost),hours:toNum(form.hours),hourValue:toNum(form.hourValue),fee:toNum(form.fee),margin:toNum(form.margin),marketPrice:toNullableNum(form.marketPrice),evidence:str(form.evidence).trim()};
   case "experiment":return {...common,channel:str(form.channel),hypothesis:str(form.hypothesis).trim(),metric:str(form.metric),sample:toNum(form.sample),successes:toNum(form.successes),minimum:toNum(form.minimum),target:toNum(form.target),deadline:str(form.deadline),decision:str(form.decision)};
   case "content":return {...common,channel:str(form.channel),cta:str(form.cta),draft:str(form.draft),status:str(form.status),publishedUrl:str(form.publishedUrl)};
   case "allocation":return {...common,gross:toNum(form.gross),cost:toNum(form.cost),hours:toNum(form.hours),reference:str(form.reference).trim()};
   case "knowledge":return {...common,lesson:str(form.lesson).trim(),outcome:str(form.outcome)};
   case "watch":return {...common,query:str(form.query).trim(),provider:str(form.provider),enabled:form.enabled===true};
   case "brief":return {...common,role:str(form.role),draft:str(form.draft),reviewed:form.reviewed===true};
   case "workspaceContact":return {...common,contact:str(form.contact).trim(),status:str(form.status),nextDate:str(form.nextDate),nextAction:str(form.nextAction)};
   case "workspaceTask":return {...common,status:str(form.status),nextDate:str(form.nextDate),nextAction:str(form.nextAction).trim(),reference:str(form.reference).trim()};
  }
 }
 async function save(){
  if(!snapshot)throw Error("Load the local Resources store before saving.");
  setBusy(true);setError("");setNotice("");
  try{const record=buildRecord();const result=await api({kind:"upsert",revision:snapshot.store.revision,record});setSnapshot(old=>old?{...old,store:result.store}:old);setSelected(str(record.id));setForm(old=>({...old,id:str(record.id)}));setNotice("Saved to the private Bennie Resources store on this Mac.");}
  catch(e){setError(e instanceof Error?e.message:"Unable to save local Resources record.");}
  finally{setBusy(false);}
 }
 async function remove(){
  if(!snapshot||!selected||!window.confirm("Permanently remove this local Resources business record? This does not affect public products, checkout or the hosted Resources service."))return;
  setBusy(true);setError("");setNotice("");
  try{const result=await api({kind:"delete",revision:snapshot.store.revision,id:selected});setSnapshot(old=>old?{...old,store:result.store}:old);setSelected("");setForm(blank(kindFilter==="all"?"market":kindFilter));setNotice("Local record removed.");}
  catch(e){setError(e instanceof Error?e.message:"Unable to remove local record.");}
  finally{setBusy(false);}
 }
 const commonFields=<><FieldText title="Title" value={form.title} onChange={v=>set("title",v)} placeholder="Name this item"/><div className="grid gap-3 sm:grid-cols-2"><FieldText title="Record date" type="date" value={form.day} onChange={v=>set("day",v)}/><FieldText title="Source URL (optional unless required by this type)" value={form.source} onChange={v=>set("source",v)} placeholder="https://…"/></div><FieldArea title="Notes" value={form.notes} onChange={v=>set("notes",v)} rows={2}/></>;
 let fields:React.ReactNode=null;
 if(selectedKind==="market")fields=<><label className="block text-sm font-medium">Evidence category<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={str(form.category)} onChange={e=>set("category",e.target.value)}>{["buyer demand","competitor","price","customer objection"].map(v=><option key={v}>{v}</option>)}</select></label><FieldArea title="Evidence (minimum 10 characters)" value={form.evidence} onChange={v=>set("evidence",v)} rows={5}/><div className="grid grid-cols-2 gap-3"><FieldText title="Observed price (optional)" type="number" value={form.price} onChange={v=>set("price",v)}/><FieldText title="Currency" value={form.currency} onChange={v=>set("currency",v)}/></div></>;
 if(selectedKind==="offer")fields=<><div className="grid gap-3 sm:grid-cols-2"><FieldText title="Direct cost" type="number" value={form.cost} onChange={v=>set("cost",v)}/><FieldText title="Hours required" type="number" value={form.hours} onChange={v=>set("hours",v)}/><FieldText title="Value per hour" type="number" value={form.hourValue} onChange={v=>set("hourValue",v)}/><FieldText title="Fee (%)" type="number" value={form.fee} onChange={v=>set("fee",v)}/><FieldText title="Target margin (%)" type="number" value={form.margin} onChange={v=>set("margin",v)}/><FieldText title="Market price (optional)" type="number" value={form.marketPrice} onChange={v=>set("marketPrice",v)}/></div><FieldArea title="Evidence and assumptions" value={form.evidence} onChange={v=>set("evidence",v)} rows={4}/><p className="text-xs text-muted-foreground">This is a local pricing model only. It never changes the live Resources catalogue or checkout price.</p></>;
 if(selectedKind==="experiment")fields=<><div className="grid gap-3 sm:grid-cols-2"><FieldText title="Channel" value={form.channel} onChange={v=>set("channel",v)}/><FieldText title="Success metric" value={form.metric} onChange={v=>set("metric",v)}/><FieldText title="Sample size" type="number" value={form.sample} onChange={v=>set("sample",v)}/><FieldText title="Successes" type="number" value={form.successes} onChange={v=>set("successes",v)}/><FieldText title="Minimum sample" type="number" value={form.minimum} onChange={v=>set("minimum",v)}/><FieldText title="Target (%)" type="number" value={form.target} onChange={v=>set("target",v)}/><FieldText title="Deadline" type="date" value={form.deadline} onChange={v=>set("deadline",v)}/></div><FieldArea title="Hypothesis" value={form.hypothesis} onChange={v=>set("hypothesis",v)}/><FieldArea title="Decision / learning" value={form.decision} onChange={v=>set("decision",v)} rows={2}/></>;
 if(selectedKind==="content")fields=<><div className="grid gap-3 sm:grid-cols-2"><FieldText title="Channel" value={form.channel} onChange={v=>set("channel",v)}/><label className="block text-sm font-medium">Status<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={str(form.status)} onChange={e=>set("status",e.target.value)}>{["idea","draft","reviewed","published"].map(v=><option key={v}>{v}</option>)}</select></label></div><FieldArea title="Content draft" value={form.draft} onChange={v=>set("draft",v)} rows={7}/><FieldText title="Call to action" value={form.cta} onChange={v=>set("cta",v)}/><FieldText title="Published URL (required when status is published)" value={form.publishedUrl} onChange={v=>set("publishedUrl",v)}/><p className="text-xs text-muted-foreground">Saving a record never publishes it automatically.</p></>;
 if(selectedKind==="allocation")fields=<><div className="grid gap-3 sm:grid-cols-3"><FieldText title="Gross revenue" type="number" value={form.gross} onChange={v=>set("gross",v)}/><FieldText title="Direct cost" type="number" value={form.cost} onChange={v=>set("cost",v)}/><FieldText title="Hours" type="number" value={form.hours} onChange={v=>set("hours",v)}/></div><FieldText title="Evidence / receipt reference" value={form.reference} onChange={v=>set("reference",v)}/><p className="text-xs text-muted-foreground">One Resources allocation per day. The amount is only treated as reconciled when it matches the portfolio journal evidence.</p></>;
 if(selectedKind==="knowledge")fields=<><FieldArea title="Lesson" value={form.lesson} onChange={v=>set("lesson",v)} rows={5}/><FieldArea title="Observed outcome" value={form.outcome} onChange={v=>set("outcome",v)} rows={2}/></>;
 if(selectedKind==="watch")fields=<><FieldText title="Search query" value={form.query} onChange={v=>set("query",v)}/><label className="block text-sm font-medium">Provider<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={str(form.provider)} onChange={e=>set("provider",e.target.value)}>{["hn","hn-comments","uk","freelancer","github","jobicy"].map(v=><option key={v}>{v}</option>)}</select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.enabled===true} onChange={e=>set("enabled",e.target.checked)}/> Enable this research watch</label><p className="text-xs text-muted-foreground">The watch uses the existing local Revenue OS monitor lease. It does not contact or message buyers.</p></>;
 if(selectedKind==="brief")fields=<><label className="block text-sm font-medium">Role<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={str(form.role)} onChange={e=>set("role",e.target.value)}>{["CEO","CFO","Researcher","Sales","Marketing","COO","Analyst","Auditor"].map(v=><option key={v}>{v}</option>)}</select></label><FieldArea title="Role brief / working draft" value={form.draft} onChange={v=>set("draft",v)} rows={7}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.reviewed===true} onChange={e=>set("reviewed",e.target.checked)}/> Mark reviewed</label></>;
 if(selectedKind==="workspaceContact")fields=<><FieldText title="Contact / organisation" value={form.contact} onChange={v=>set("contact",v)}/><label className="block text-sm font-medium">Status<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={str(form.status)} onChange={e=>set("status",e.target.value)}>{["new","qualified","customer","closed"].map(v=><option key={v}>{v}</option>)}</select></label><FieldText title="Next date (optional)" type="date" value={form.nextDate} onChange={v=>set("nextDate",v)}/><FieldText title="Next action" value={form.nextAction} onChange={v=>set("nextAction",v)}/></>;
 if(selectedKind==="workspaceTask")fields=<><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">Status<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={str(form.status)} onChange={e=>set("status",e.target.value)}>{["planned","in progress","done","cancelled"].map(v=><option key={v}>{v}</option>)}</select></label><FieldText title="Due date" type="date" value={form.nextDate} onChange={v=>set("nextDate",v)}/></div><FieldText title="Next action" value={form.nextAction} onChange={v=>set("nextAction",v)}/><FieldText title="Completion evidence reference" value={form.reference} onChange={v=>set("reference",v)}/></>;
 return <section className="space-y-5">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">Resources business records</h2><p className="mt-1 text-sm text-muted-foreground">Offers, market evidence, experiments, content, allocations, lessons, research watches and working tasks. Stored locally in the existing Resources Revenue OS file.</p></div><div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={()=>void refresh()}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button><Button disabled={busy} onClick={newRecord}><Plus className="mr-2 h-4 w-4"/>New record</Button></div></header>
  {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
  <div className="grid items-start gap-4 xl:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.1fr)]">
   <section className="rounded-xl border bg-card"><header className="flex items-center justify-between gap-3 border-b p-4"><div><h3 className="font-semibold">Local record library</h3><p className="text-xs text-muted-foreground">{rows.length} Resources records · revision {snapshot?.store.revision??"—"}</p></div><select className="h-9 rounded-md border bg-background px-2 text-xs" value={kindFilter} onChange={e=>setKindFilter(e.target.value as Kind|"all")}><option value="all">All types</option>{kinds.map(k=><option key={k.id} value={k.id}>{k.label}</option>)}</select></header><div className="max-h-[680px] divide-y overflow-y-auto">{filtered.map(row=>{const meta=kinds.find(k=>k.id===row.kind),Icon=meta?.icon||BookOpen;return <button key={row.id} type="button" onClick={()=>edit(row)} aria-pressed={selected===row.id} className={"flex w-full items-start gap-3 p-3 text-left transition "+(selected===row.id?"bg-indigo-50 dark:bg-indigo-950/30":"hover:bg-muted/50")}><Icon className="mt-1 h-4 w-4 shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{row.title}</span><span className="mt-1 block text-xs text-muted-foreground">{meta?.label||label(row.kind)} · {row.day||"No date"}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{str(row.notes)||str(row.evidence)||str(row.lesson)||str(row.hypothesis)||""}</span></span><Badge variant="outline">{row.kind}</Badge></button>;})}{!filtered.length&&<p className="p-8 text-center text-sm text-muted-foreground">{loading?"Loading local records…":"No matching records yet. Create the first one."}</p>}</div></section>
   <section className="rounded-xl border bg-card"><header className="border-b p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{selected?"Edit Resources record":"Create Resources record"}</h3><p className="text-xs text-muted-foreground">Only Resources-scoped record types can be changed here.</p></div>{selected&&<Button size="sm" variant="ghost" onClick={()=>void remove()} disabled={busy}><Trash2 className="mr-1 h-4 w-4"/>Delete local record</Button>}</div></header><div className="space-y-4 p-4">
    <label className="block text-sm font-medium">Record type<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={selectedKind} onChange={e=>{setSelected("");setForm(blank(e.target.value as Kind));}} disabled={!!selected}>{kinds.map(k=><option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
    {commonFields}{fields}
    <div className="flex flex-wrap gap-2"><Button onClick={()=>void save()} disabled={busy||loading||str(form.title).trim().length<1}><Save className="mr-2 h-4 w-4"/>Save locally</Button><Button variant="outline" disabled={busy} onClick={newRecord}>New / clear</Button></div>
    <p className="text-xs text-muted-foreground">This edits the private local Resources store only. It does not change live prices, public product pages, online checkout, paid downloads or social channels.</p>
   </div></section>
  </div>
 </section>;
}
