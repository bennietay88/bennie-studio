import { useEffect,useState } from "react";
import { supabase } from "../../lib/supabase";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
type Profile={id:string;label:string;application:string;projectId:string;teamId:string};
type Connection={projectId:string;teamId:string;token:string};
const apps=["bennie-studio","portfolio","resources","sitefoundry","book-funnels","other"];
async function request(path="",options:RequestInit={}){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw Error("Sign in again.");
  const r=await fetch("/api/admin/environment-manager/projects"+path,{...options,cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"}});
  const result=await r.json().catch(()=>null);
  if(!r.ok||!result)throw Error(result?.error||"Project profile request failed.");
  return result;
}
export default function DeploymentProfiles({onPick,source,destination,busy:parentBusy}:{onPick:(which:"source"|"destination",value:Connection)=>void;source:Connection;destination:Connection;busy:boolean}){
  const [profiles,setProfiles]=useState<Profile[]>([]),[label,setLabel]=useState(""),[application,setApplication]=useState(apps[0]),[selected,setSelected]=useState(""),[busy,setBusy]=useState(false),[production,setProduction]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  async function load(){setBusy(true);setError("");try{const r=await request();setProduction(r.production);setProfiles(r.profiles);}catch(e){setError(e instanceof Error?e.message:"Profiles unavailable.");}finally{setBusy(false);}}
  useEffect(()=>{void load();},[]);
  const profile=profiles.find(p=>p.id===selected);
  async function save(which:"source"|"destination"){
    const c=which==="source"?source:destination;setBusy(true);setError("");setNotice("");
    try{await request("",{method:"POST",body:JSON.stringify({label,application,projectId:c.projectId,teamId:c.teamId})});setNotice("Project profile saved without access tokens.");setLabel("");await load();}catch(e){setError(e instanceof Error?e.message:"Save failed.");}finally{setBusy(false);}
  }
  async function remove(){if(!profile||!window.confirm("Remove this saved profile? This does not modify Vercel."))return;setBusy(true);setError("");try{await request("/"+profile.id,{method:"DELETE",body:JSON.stringify({confirm:"REMOVE PROFILE"})});setSelected("");await load();}catch(e){setError(e instanceof Error?e.message:"Remove failed.");}finally{setBusy(false);}}
  const disabled=busy||parentBusy;
  return <div className="space-y-2 rounded border p-3">
    <h3 className="font-semibold">Saved application deployment profiles</h3>
    <p className="text-xs text-muted-foreground">Keep project IDs for multiple applications and accounts. Selecting a profile clears any entered access token; tokens are never stored. Profiles do not change application runtime dependencies.</p>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    {production&&<><label className="block text-xs">Saved project<select className="block w-full rounded border bg-background p-2" value={selected} disabled={disabled} onChange={e=>setSelected(e.target.value)}><option value="">Select saved project</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.application} · {p.label} · {p.projectId}</option>)}</select></label>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={disabled||!profile} onClick={()=>profile&&onPick("source",{projectId:profile.projectId,teamId:profile.teamId,token:""})}>Use as source</Button><Button variant="outline" disabled={disabled||!profile} onClick={()=>profile&&onPick("destination",{projectId:profile.projectId,teamId:profile.teamId,token:""})}>Use as destination</Button><Button variant="outline" disabled={disabled||!profile} onClick={()=>void remove()}>Remove profile</Button></div>
    <div className="grid gap-2 md:grid-cols-2"><label className="block text-xs">Application<select className="block w-full rounded border bg-background p-2" value={application} disabled={disabled} onChange={e=>setApplication(e.target.value)}>{apps.map(a=><option key={a}>{a}</option>)}</select></label><label className="block text-xs">Profile label<Input value={label} disabled={disabled} onChange={e=>setLabel(e.target.value)} placeholder="e.g. Production / new account"/></label></div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={disabled||!label.trim()||!source.projectId} onClick={()=>void save("source")}>Save entered source</Button><Button variant="outline" disabled={disabled||!label.trim()||!destination.projectId} onClick={()=>void save("destination")}>Save entered destination</Button></div>
    </>}
  </div>;
}
