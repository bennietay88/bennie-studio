import { useEffect,useState } from "react";
import { supabase } from "../../lib/supabase";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
type Row={key:string;enabled:boolean;stored:boolean;updatedAt:string|null;fallbackConfigured:boolean};
type Registry={storeReady:boolean;production:boolean;rows:Row[]};
async function request(path="",options:RequestInit={}){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw Error("Sign in again.");
  const r=await fetch("/api/admin/environment-manager/ai-secrets"+path,{...options,cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"}});
  const result=await r.json().catch(()=>null);
  if(!r.ok||!result)throw Error(result?.error||"Credential request failed.");
  return result;
}
export default function RuntimeAiSecrets(){
  const [data,setData]=useState<Registry|null>(null);
  const [key,setKey]=useState("");
  const [secret,setSecret]=useState("");
  const [confirm,setConfirm]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function load(){setBusy(true);setError("");try{setData(await request());}catch(e){setError(e instanceof Error?e.message:"Registry unavailable.");}finally{setBusy(false);}}
  useEffect(()=>{void load();},[]);
  const row=data?.rows.find(r=>r.key===key);
  async function save(action:"save"|"adopt"|"reset"|"activate"|"verify"){
    setBusy(true);setError("");setNotice("");
    try{await request("/"+encodeURIComponent(key),{method:"PUT",body:JSON.stringify({action,confirmKey:confirm,...(action==="save"?{secret}:{})})});setNotice(action==="verify"?"Provider accepted a read-only model-list request. Full generation still needs a workflow test.":"Credential configuration saved. Provider calls in the migrated routes use the new source without a deployment.");await load();}
    catch(e){setError(e instanceof Error?e.message:"Credential update failed.");}
    finally{setBusy(false);setSecret("");setConfirm("");}
  }
  return <Card className="space-y-4 p-6">
    <div><h2 className="text-xl font-semibold">AI Secrets Vault</h2><p className="text-sm text-muted-foreground">Production-only OpenAI and DeepSeek credentials for customer AI generation, internal AI drafts, funnel strategy and the DeepSeek proxy. Values are encrypted in Supabase Vault and never displayed or exported. Existing Vercel values remain as fallback.</p></div>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    <Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh status</Button>
    {data&&!data.production&&<p>Vault editing is available only on the production admin dashboard.</p>}
    {data?.storeReady&&<>
      {data.rows.map(r=><div key={r.key} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm"><span className="font-mono">{r.key}</span><span>{r.enabled?"Vault enabled":r.stored?"Vault disabled":"Not stored"} · {r.fallbackConfigured?"Vercel fallback available":"No fallback"}</span></div>)}
      <label className="block text-sm">Provider credential<select className="block rounded border bg-background p-2" value={key} disabled={busy} onChange={e=>{setKey(e.target.value);setSecret("");setConfirm("");}}><option value="">Select credential</option>{data.rows.map(r=><option key={r.key}>{r.key}</option>)}</select></label>
      {row&&<div className="space-y-2"><p className="text-xs text-muted-foreground">A production MFA session is required. Adopting copies the current deployment value server-side without revealing it. Reset disables Vault use but retains the encrypted record.</p>
        <label className="block text-xs">Replacement value<Input type="password" autoComplete="off" value={secret} disabled={busy} onChange={e=>setSecret(e.target.value)}/></label>
        <label className="block text-xs">Confirm credential name<Input value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label>
        <div className="flex flex-wrap gap-2"><Button disabled={busy||confirm!==key||!secret} onClick={()=>void save("save")}>Save or rotate</Button><Button variant="outline" disabled={busy||confirm!==key||!row.fallbackConfigured} onClick={()=>void save("adopt")}>Adopt existing Vercel value</Button><Button variant="outline" disabled={busy||confirm!==key||!row.enabled||!row.fallbackConfigured} onClick={()=>void save("reset")}>Use deployment fallback</Button><Button variant="outline" disabled={busy||confirm!==key||!row.stored||row.enabled} onClick={()=>void save("activate")}>Verify and activate restored key</Button><Button variant="outline" disabled={busy||confirm!==key||(!row.enabled&&!row.fallbackConfigured)} onClick={()=>void save("verify")}>Test provider access</Button></div>
      </div>}
    </>}
  </Card>;
}
