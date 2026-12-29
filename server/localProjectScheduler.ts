import {projectFeed,checkJobicyStatuses} from "./localProjectFeed.js";
import {listLocalProjectOwners,readLocalProjectStore,updateLocalProjectStore} from "./localProjectStore.js";
import {detectCountry,selectDiscoveryWindow,mergeProjects,type Project} from "../src/lib/localProjectDiscovery.js";

/** Runs only inside the loopback worker. No Vercel cron, Supabase rows or paid APIs. */
export function startLocalProjectDiscoveryScheduler(options:{intervalMs?:number;now?:()=>number;discover?:typeof projectFeed}={}){
 const intervalMs=options.intervalMs??60_000;
 const now=options.now??Date.now;
 const discover=options.discover??projectFeed;
 let stopped=false,inFlight:Promise<void>|null=null;
 const tick=async():Promise<void>=>{
  if(stopped)return;
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   try{
    const owners=await listLocalProjectOwners();
    const due:string[]=[];
    for(const owner of owners){
     const store=await readLocalProjectStore(owner);
     const last=store.lastDiscoveryAt?Date.parse(store.lastDiscoveryAt):NaN;
     if(store.scheduleHours>0&&(!Number.isFinite(last)||now()-last>=store.scheduleHours*3_600_000))due.push(owner);
    }
    if(!due.length)return;
    const result=await discover();
    const selected=selectDiscoveryWindow<Partial<Project>>(result.items||[],now());
    for(const owner of due){
     const current=await readLocalProjectStore(owner);
     const filtered=selected.items.filter(item=>{
      const country=item.country&&item.country!=="Unknown"?item.country:detectCountry([item.location,item.brief,item.title].filter(Boolean).join(" "));
      return country==="Unknown"||current.targetCountries.includes(country as any);
     });
     await updateLocalProjectStore(owner,current=>{
      const incoming=filtered.map(item=>({...item,source:item.source||"Public feed"}));
      return {...current,projects:mergeProjects(current.projects,incoming),lastDiscoveryAt:new Date(now()).toISOString(),lastDiscoveryCount:incoming.length,unavailableSources:result.unavailable||[]};
     });
     try{
      const saved=await readLocalProjectStore(owner);
      const statuses=await checkJobicyStatuses(saved.projects.filter(p=>p.source==="Jobicy"&&p.sourceId).map(p=>p.sourceId));
      if(statuses.size)await updateLocalProjectStore(owner,current=>({...current,projects:current.projects.map(p=>{
       const status=p.sourceId?statuses.get(p.sourceId):undefined;
       return status&&status!=="Unverified"&&p.statusOverride!=="true"?{...p,listingStatus:status}:p;
      })}));
     }catch{/* Availability checks are best-effort; never lose discovered listings. */}
    }
   }catch(error){
    const message=error instanceof Error?error.message:"LOCAL_DISCOVERY_FAILED";
    process.stderr.write("[local-project-discovery] "+message.slice(0,160)+"\n");
   }
  })();
  try{await inFlight;}finally{inFlight=null;}
 };
 const timer=setInterval(()=>void tick(),intervalMs);
 timer.unref?.();
 void tick();
 return {stop(){stopped=true;clearInterval(timer);},runNow:tick};
}
