import DeploymentAdoption from "./DeploymentAdoption";
import PortableConfigBackup from "./PortableConfigBackup";
import BootstrapMigrationChecklist from "./BootstrapMigrationChecklist";
import RuntimeIntegrationSecrets from "./RuntimeIntegrationSecrets";
import RuntimeAiSecrets from "./RuntimeAiSecrets";
import VercelMigrationManager from "./VercelMigrationManager";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

type Row = {key:string;type:string;secret:boolean;configured:boolean;managed:boolean};
type Inventory = {application:string;environment:string;storeReady:boolean;rows:Row[];managed:Record<string,string>};
async function request(path = "", options: RequestInit = {}) {
  const {data:{session}} = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sign in again to manage configuration.");
  const response = await fetch("/api/admin/environment-manager"+path,{...options,cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"}});
  const result = await response.json().catch(()=>null);
  if (!response.ok || !result) throw new Error(result?.error || "Configuration request failed.");
  return result;
}
function download(filename:string, content:string, mime:string) {
  const url = URL.createObjectURL(new Blob([content],{type:mime}));
  const link = document.createElement("a");
  link.href=url; link.download=filename; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function EnvironmentManager() {
  const [data,setData]=useState<Inventory|null>(null);
  const [draft,setDraft]=useState<Record<string,string>>({});
  const [search,setSearch]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function load() {
    setBusy(true);setError("");
    try { const next:Inventory=await request();setData(next);setDraft(next.managed); }
    catch(e){setError(e instanceof Error?e.message:"Configuration unavailable.");}
    finally{setBusy(false);}
  }
  useEffect(()=>{void load();},[]);
  async function save(key:string,value:string|null) {
    setBusy(true);setError("");
    try {await request("/"+encodeURIComponent(key),{method:"PUT",body:JSON.stringify({value})});await load();}
    catch(e){setError(e instanceof Error?e.message:"Save failed.");setBusy(false);}
  }
  const rows=data?.rows.filter(r=>r.key.toLowerCase().includes(search.toLowerCase()))??[];
  return <div className="space-y-5">{data&&<DeploymentAdoption rows={data.rows} production={data.environment==="production"&&data.storeReady} onChanged={()=>void load()}/>}<Card className="space-y-5 p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">Environment &amp; Configuration Manager</h2><p className="text-sm text-muted-foreground">Known application variables and runtime overrides. Secret values are never displayed or exported.</p></div><Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button></div>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {data && <>
      <p className="text-sm">Application: {data.application} · Environment: {data.environment} · {data.rows.length} known variables</p>
      {!data.storeReady && <p role="status" className="text-sm text-amber-600">Configuration migration is not available. Existing Vercel values remain in use.</p>}
      <div className="flex flex-wrap gap-2"><Input className="max-w-xs" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Filter variables" aria-label="Filter variables"/><Button variant="outline" onClick={()=>download("environment-inventory.csv",["Variable,Application,Environment,Type,Secret,Present in runtime,Managed override",...rows.map(r=>[r.key,data.application,data.environment,r.type,r.secret,r.configured,r.managed].join(","))].join("\n"),"text/csv")}>Export CSV</Button><Button variant="outline" onClick={()=>download(".env.example",rows.map(r=>r.key+"=").join("\n")+"\n","text/plain")}>Export .env template</Button></div>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Variable</th><th className="p-2">Type</th><th className="p-2">Status</th></tr></thead><tbody>{rows.map(row=><tr key={row.key} className="border-b"><td className="p-2 font-mono">{row.key}</td><td className="p-2">{row.type}{row.secret?" / secret":""}</td><td className="p-2">{row.managed?(row.type==="vault"?"Vault enabled":"Managed override"):row.configured?"Present":"Not present in this runtime"}</td></tr>)}</tbody></table></div>
      <div className="space-y-3"><h3 className="font-semibold">Runtime email configuration</h3><p className="text-sm text-muted-foreground">Existing Resend provider assignments take precedence. Manage Resend and Hostinger credentials in Email Provider Settings. AI provider keys are managed separately in the AI Secrets Vault. Other variables remain inventory-only until their runtime dependencies are migrated.</p>
      {["SALES_REPLY_TO","RESEND_FROM_EMAIL"].map(key=><div key={key} className="space-y-2"><label className="text-sm font-mono" htmlFor={key}>{key}</label><div className="flex flex-wrap gap-2"><Input id={key} className="max-w-sm" type="email" value={draft[key]||""} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))} placeholder="No override — use existing configuration"/><Button disabled={busy||!data.storeReady||data.environment!=="production"||!draft[key]} onClick={()=>void save(key,draft[key])}>Save override</Button><Button variant="outline" disabled={busy||!data.storeReady||data.environment!=="production"||!data.managed[key]} onClick={()=>void save(key,null)}>Reset</Button></div></div>)}</div>
    </>}
  </Card><RuntimeAiSecrets /><RuntimeIntegrationSecrets /><PortableConfigBackup /><VercelMigrationManager /><BootstrapMigrationChecklist /></div>;
}
