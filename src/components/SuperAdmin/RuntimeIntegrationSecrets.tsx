import { useEffect,useState } from "react";
import { supabase } from "../../lib/supabase";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
type Row={key:string;enabled:boolean;stored:boolean;updatedAt:string|null;fallbackConfigured:boolean};
type Registry={production:boolean;rows:Row[]};
async function request(path="",options:RequestInit={}){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw Error("Sign in again.");
  const r=await fetch("/api/admin/environment-manager/integrations"+path,{...options,cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"}});
  const result=await r.json().catch(()=>null);
  if(!r.ok||!result)throw Error(result?.error||"Integration credential request failed.");
  return result;
}
export default function RuntimeIntegrationSecrets(){
  const [data,setData]=useState<Registry|null>(null),[key,setKey]=useState(""),[secret,setSecret]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  async function load(){setBusy(true);setError("");try{setData(await request());}catch(e){setError(e instanceof Error?e.message:"Registry unavailable.");}finally{setBusy(false);}}
  useEffect(()=>{void load();},[]);
  const row=data?.rows.find(r=>r.key===key);
  async function save(action:"adopt"|"rotate"|"reset"|"activate"|"verify"){
    setBusy(true);setError("");setNotice("");
    try{await request("/"+encodeURIComponent(key),{method:"PUT",body:JSON.stringify({action,confirmKey:confirm,...(action==="rotate"?{secret}:{})})});setNotice(action==="verify"?(key==="HOSTINGER_MAIL_API_TOKEN"?"Hostinger Mail API token verified.":"Stripe accepted the read-only account request. A full payment flow still requires separate verification."):"Configuration saved. Verify actual service connectivity before removing deployment fallbacks.");await load();}
    catch(e){setError(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);setSecret("");setConfirm("");}
  }
  return <Card className="space-y-4 p-6">
    <div><h2 className="text-xl font-semibold">Payment &amp; integration Vault</h2><p className="text-sm text-muted-foreground">Manage approved platform credentials without exposing values. Live Stripe rotation checks that both keys belong to the same account. Merchant-owned and test credentials are not modified.</p></div>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    <Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh status</Button>
    {data&&!data.production&&<p>Production only.</p>}
    {data?.production&&<>{data.rows.map(r=><div key={r.key} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm"><span className="font-mono">{r.key}</span><span>{r.enabled?"Vault enabled":r.stored?"Vault disabled":"Not stored"} · {r.fallbackConfigured?"Vercel fallback available":"No fallback"}</span></div>)}
    <label className="block text-sm">Credential<select className="block rounded border bg-background p-2" value={key} disabled={busy} onChange={e=>{setKey(e.target.value);setSecret("");setConfirm("");}}><option value="">Select credential</option>{data.rows.map(r=><option key={r.key}>{r.key}</option>)}</select></label>
    {row&&<div className="space-y-2"><p className="text-xs text-muted-foreground">For Hostinger, use the Agentic Mail API token from Emails → Mailboxes → Agentic Mail → API access, not the general hPanel Dev tools API token. Select hello@bennietay.com or All mailboxes, and enable Mail API permissions. The app verifies the token with Hostinger before saving it.</p><p className="text-xs text-muted-foreground">Adopt copies the existing working value inside the server. For webhook and email credentials, coordinate rotation with the provider and verify the deployment before adopting again.</p>
    {(key==="STRIPE_SECRET_KEY"||key==="HOSTINGER_MAIL_API_TOKEN")&&<label className="block text-xs">{key==="STRIPE_SECRET_KEY"?"New live Stripe key (same account)":"New Hostinger Agentic Mail API token"}<Input type="password" autoComplete="off" disabled={busy} value={secret} onChange={e=>setSecret(e.target.value)}/></label>}
    <label className="block text-xs">Confirm exact credential name<Input value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><Button disabled={busy||confirm!==key||!row.fallbackConfigured} onClick={()=>void save("adopt")}>Adopt Vercel value</Button>{(key==="STRIPE_SECRET_KEY"||key==="HOSTINGER_MAIL_API_TOKEN")&&<Button variant="outline" disabled={busy||confirm!==key||!secret} onClick={()=>void save("rotate")}>{key==="STRIPE_SECRET_KEY"?"Verify account and rotate":"Save API token"}</Button>}<Button variant="outline" disabled={busy||confirm!==key||!row.enabled||!row.fallbackConfigured} onClick={()=>void save("reset")}>Use deployment fallback</Button><Button variant="outline" disabled={busy||confirm!==key||!row.stored||row.enabled} onClick={()=>void save("activate")}>Activate restored key</Button>{(key==="STRIPE_SECRET_KEY"||key==="HOSTINGER_MAIL_API_TOKEN")&&<Button variant="outline" disabled={busy||confirm!==key||(!row.enabled&&!row.fallbackConfigured)} onClick={()=>void save("verify")}>{key==="STRIPE_SECRET_KEY"?"Test Stripe account access":"Verify Hostinger API token"}</Button>}</div>
    </div>}</>}
  </Card>;
}
