import DeploymentProfiles from "./DeploymentProfiles";
import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

type Row={key:string;type:string;targets:string[];branchSpecific:boolean;customEnvironment:boolean};
type Manifest={rows:Row[];hiddenProductionEnvCount:number};
type Connection={projectId:string;teamId:string;token:string};
const blank:Connection={projectId:"",teamId:"",token:""};
const targetOptions=["production","preview","development"];
const csv=(value:string)=>'"'+( /^[=+@\-\t\r]/.test(value)?"'":"")+value.replace(/"/g,'""')+'"';
function download(name:string,content:string,mime:string) {
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function request(path:string,body:unknown) {
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw new Error("Sign in again.");
  const res=await fetch("/api/admin/environment-manager/vercel/"+path,{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result)throw new Error(result?.error||"Vercel request failed.");
  return result;
}
function ConnectionFields({name,value,onChange,busy}:{name:string;value:Connection;onChange:(v:Connection)=>void;busy:boolean}) {
  return <fieldset disabled={busy} className="space-y-2"><legend className="font-semibold">{name}</legend>
    <label className="block text-xs">Project ID<Input value={value.projectId} onChange={e=>onChange({...value,projectId:e.target.value})} placeholder="prj_..." /></label>
    <label className="block text-xs">Team ID (optional)<Input value={value.teamId} onChange={e=>onChange({...value,teamId:e.target.value})} placeholder="team_..." /></label>
    <label className="block text-xs">Scoped Vercel access token<Input type="password" autoComplete="off" value={value.token} onChange={e=>onChange({...value,token:e.target.value})} /></label>
  </fieldset>;
}
function cleaned(c:Connection){return {...c,teamId:c.teamId||undefined};}
export default function VercelMigrationManager() {
  const [source,setSource]=useState<Connection>(blank);
  const [destination,setDestination]=useState<Connection>(blank);
  const [sourceManifest,setSourceManifest]=useState<Manifest|null>(null);
  const [destinationManifest,setDestinationManifest]=useState<Manifest|null>(null);
  const [sourceLabel,setSourceLabel]=useState("");
  const [destLabel,setDestLabel]=useState("");
  const [target,setTarget]=useState("production");
  const [secretText,setSecretText]=useState("");
  const [protect,setProtect]=useState(true);
  const [confirmProject,setConfirmProject]=useState("");
  const [replaceIndex,setReplaceIndex]=useState("");
  const [replacementSecret,setReplacementSecret]=useState("");
  const [confirmKey,setConfirmKey]=useState("");
  const replacement=replaceIndex===""?null:destinationManifest?.rows[Number(replaceIndex)]??null;
  const replaceable=(row:Row)=>!row.branchSpecific&&!row.customEnvironment&&row.targets.length>0&&row.type!=="system"&&row.type!=="unknown"&&!/^VERCEL_(?:PROJECT_ID|TEAM_ID|ORG_ID|TOKEN|ENV|URL|GIT_)/.test(row.key);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [filter,setFilter]=useState("");
  async function scan(which:"source"|"destination") {
    const connection=which==="source"?source:destination;
    setBusy(true);setError("");setNotice("");
    try {
      const data:Manifest=await request("scan",cleaned(connection));
      if(which==="source"){setSourceManifest(data);setSourceLabel(connection.projectId);}
      else{setDestinationManifest(data);setDestLabel(connection.projectId);setReplaceIndex("");setReplacementSecret("");setConfirmKey("");}
    }catch(e){setError(e instanceof Error?e.message:"Scan failed.");}
    finally{setBusy(false);if(which==="source")setSource(s=>({...s,token:""}));else setDestination(s=>({...s,token:""}));}
  }
  const plan=(sourceManifest?.rows??[]).flatMap(row=>(row.targets.length?row.targets:["custom"]).map(t=>{
    const review=row.branchSpecific||row.customEnvironment||t==="custom"||row.type==="system"||row.type==="unknown"||/^VERCEL_(?:PROJECT_ID|TEAM_ID|ORG_ID|TOKEN|ENV|URL|GIT_)/.test(row.key);
    const present=destinationManifest?.rows.some(d=>d.key===row.key&&d.targets.includes(t));
    const status=review?"Manual review":!destinationManifest?"Not compared":present?"Already present (value not compared)":row.type==="sensitive"||row.type==="secret"?"Replacement credential required":"Missing";
    return {key:row.key,target:t,type:row.type,status};
  }));
  const visible=plan.filter(r=>r.key.toLowerCase().includes(filter.toLowerCase()));
  const keys=[...new Set(plan.filter(r=>r.target===target&&r.status!=="Manual review"&&!r.status.startsWith("Already present")).map(r=>r.key))];
  async function submitImport() {
    setBusy(true);setError("");setNotice("");
    try {
      const result=await request("import",{connection:cleaned(destination),target,secretText,protect,confirmProject});
      setNotice(result.verified.length+" of "+result.requested.length+" variable names verified on the destination. Redeploy separately after checking configuration.");
      setDestinationManifest(null);setDestLabel("");
    }catch(e){setError(e instanceof Error?e.message:"Import failed. Rescan before retrying.");}
    finally{setBusy(false);setSecretText("");setDestination(d=>({...d,token:""}));setConfirmProject("");}
  }
  async function submitReplacement() {
    if(!replacement)return;
    setBusy(true);setError("");setNotice("");
    try {
      const result=await request("replace",{connection:cleaned(destination),key:replacement.key,targets:replacement.targets,secretValue:replacementSecret,confirmProject,confirmKey});
      setNotice(result.metadataVerified?"Vercel accepted the replacement; variable metadata verified. Redeploy separately to use the new value.":"Vercel accepted the request, but the scope could not be confirmed. Rescan before deploying.");
      setDestinationManifest(null);setDestLabel("");
    }catch(e){setError(e instanceof Error?e.message:"Replacement failed. Rescan before retrying.");}
    finally{setBusy(false);setDestination(d=>({...d,token:""}));setReplacementSecret("");setConfirmProject("");setConfirmKey("");setReplaceIndex("");}
  }
  return <Card className="space-y-4 p-6">
    <div><h2 className="text-xl font-semibold">Vercel cross-account migration</h2><p className="text-sm text-muted-foreground">Scan live variable names, compare two projects and import missing values. Access tokens remain only in the current request and are cleared after use. Existing values are never read or exported.</p></div>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
    {notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    <DeploymentProfiles source={source} destination={destination} busy={busy} onPick={(which,value)=>{if(which==="source"){setSource(value);setSourceManifest(null);setSourceLabel("");}else{setDestination(value);setDestinationManifest(null);setDestLabel("");setReplaceIndex("");setConfirmProject("");setConfirmKey("");}}}/>
    <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><ConnectionFields name="Source project" value={source} onChange={v=>{if(v.projectId!==source.projectId||v.teamId!==source.teamId){setSourceManifest(null);setSourceLabel("");}setSource(v);}} busy={busy}/><Button variant="outline" disabled={busy||!source.projectId||!source.token} onClick={()=>void scan("source")}>Scan source</Button>{sourceManifest&&<p className="text-xs">{sourceLabel}: {sourceManifest.rows.length} visible entries, {sourceManifest.hiddenProductionEnvCount} hidden</p>}</div><div className="space-y-2"><ConnectionFields name="Destination project" value={destination} onChange={v=>{if(v.projectId!==destination.projectId||v.teamId!==destination.teamId){setDestinationManifest(null);setDestLabel("");}setDestination(v);}} busy={busy}/><Button variant="outline" disabled={busy||!destination.projectId||!destination.token} onClick={()=>void scan("destination")}>Scan destination</Button>{destinationManifest&&<p className="text-xs">{destLabel}: {destinationManifest.rows.length} visible entries, {destinationManifest.hiddenProductionEnvCount} hidden</p>}</div></div>
    {sourceManifest&&<><div className="flex flex-wrap gap-2"><Input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter variable names" aria-label="Filter migration variables" className="max-w-xs"/><Button variant="outline" onClick={()=>download("vercel-migration-inventory.csv",["Source project,Destination project,Variable,Target,Type,Status",...visible.map(r=>[sourceLabel,destLabel,r.key,r.target,r.type,r.status].map(csv).join(","))].join("\n"),"text/csv")}>Export comparison CSV</Button><Button variant="outline" onClick={()=>download("vercel-"+target+".env.example",keys.map(k=>k+"=").join("\n")+"\n","text/plain")}>Export missing .env template</Button></div><div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Variable</th><th>Target</th><th>Type</th><th>Status</th></tr></thead><tbody>{visible.map((r,i)=><tr key={r.key+r.target+i} className="border-b"><td className="p-2 font-mono">{r.key}</td><td>{r.target}</td><td>{r.type}</td><td>{r.status}</td></tr>)}</tbody></table></div></>}
    <div className="space-y-3 border-t pt-4"><h3 className="font-semibold">Import missing variables</h3><p className="text-xs text-muted-foreground">Select one environment. Paste values from your own secure source or load a local .env file. Existing entries, reserved platform keys, and special scopes are not overwritten. A production MFA session is required. Import never redeploys automatically.</p>
    <label className="block text-sm">Target environment <select className="rounded border bg-background p-2" value={target} onChange={e=>setTarget(e.target.value)}>{targetOptions.map(t=><option key={t}>{t}</option>)}</select></label>
    <label className="block text-sm"><input type="checkbox" checked={protect} onChange={e=>setProtect(e.target.checked)}/> Store imported entries as protected secrets (recommended for credentials; production/preview only)</label>
    <label className="block text-xs">Load local .env file<input type="file" accept=".env,.txt,text/plain" disabled={busy} onChange={async e=>{const f=e.target.files?.[0];if(f&&f.size<=60000)setSecretText(await f.text());else if(f)setError("File is too large.");e.target.value="";}}/></label>
    <Textarea aria-label="Environment variables to import" value={secretText} onChange={e=>setSecretText(e.target.value)} autoComplete="off" spellCheck={false} placeholder="KEY=value" rows={5} style={{WebkitTextSecurity:"disc"} as React.CSSProperties}/>
    <label className="block text-xs">Confirm destination by typing its project ID<Input value={confirmProject} onChange={e=>setConfirmProject(e.target.value)} /></label>
    <Button disabled={busy||!destination.token||!destinationManifest||destinationManifest.hiddenProductionEnvCount>0||!secretText||!confirmProject||confirmProject!==destination.projectId||(protect&&target==="development")} onClick={()=>void submitImport()}>Import missing variables</Button>
    <Button variant="outline" disabled={busy} onClick={()=>{setSource(s=>({...s,token:""}));setDestination(d=>({...d,token:""}));setSecretText("");setConfirmProject("");setReplacementSecret("");setConfirmKey("");}}>Clear entered credentials</Button></div>
    {destinationManifest&&<div className="space-y-3 border-t pt-4">
      <h3 className="font-semibold">Replace an existing variable</h3>
      <p className="text-xs text-muted-foreground">The current value is never shown. A replacement affects every displayed target for that exact entry. Reserved and special-scope entries must be managed directly in Vercel.</p>
      <label className="block text-sm">Destination variable <select className="rounded border bg-background p-2" value={replaceIndex} disabled={busy} onChange={e=>{setReplaceIndex(e.target.value);setReplacementSecret("");setConfirmKey("");}}><option value="">Choose variable</option>{destinationManifest.rows.map((row,i)=>replaceable(row)?<option key={i} value={i}>{row.key} · {row.targets.join(", ")} · {row.type}</option>:null)}</select></label>
      {replacement&&replaceable(replacement)&&<>
        <label className="block text-xs">New value<Input type="password" autoComplete="off" value={replacementSecret} onChange={e=>setReplacementSecret(e.target.value)} disabled={busy}/></label>
        <label className="block text-xs">Confirm variable name<Input value={confirmKey} onChange={e=>setConfirmKey(e.target.value)} disabled={busy}/></label>
        <Button variant="destructive" disabled={busy||!destination.token||destinationManifest.hiddenProductionEnvCount>0||!replacementSecret||confirmProject!==destination.projectId||confirmKey!==replacement.key} onClick={()=>void submitReplacement()}>Replace value in {replacement.targets.join(", ")}</Button>
      </>}
    </div>}
  </Card>;
}
