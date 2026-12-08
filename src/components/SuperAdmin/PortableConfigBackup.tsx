import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

type Plan={key:string;kind:string;conflict:boolean;activation:string};
async function request(path:string,body:unknown){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw Error("Sign in again.");
  const r=await fetch("/api/admin/environment-manager/portable/"+path,{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result=await r.json().catch(()=>null);
  if(!r.ok||!result)throw Error(result?.error||"Backup request failed.");
  return result;
}
export default function PortableConfigBackup(){
  const [passphrase,setPassphrase]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [envelope,setEnvelope]=useState<unknown>(null),[plan,setPlan]=useState<Plan[]|null>(null);
  async function run(action:"export"|"preview"|"stage"){
    setBusy(true);setError("");setNotice("");
    try{
      if(action==="export"){
        const result=await request("export",{passphrase,confirm});
        const url=URL.createObjectURL(new Blob([JSON.stringify(result.envelope,null,2)],{type:"application/json"}));
        const a=document.createElement("a");a.href=url;a.download="bennie-managed-config-"+new Date().toISOString().slice(0,10)+".encrypted.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        setNotice(result.count+" managed entries encrypted. Store the file and passphrase separately.");
      }else{
        const result=await request("restore",{passphrase,envelope,mode:action,confirm});
        if(action==="preview")setPlan(result.plan);
        else{setNotice(result.restored.length+" entries restored. Secret entries remain disabled until explicitly activated.");setEnvelope(null);setPlan(null);}
      }
    }catch(e){setError(e instanceof Error?e.message:"Backup operation failed.");if(action!=="export")setPlan(null);}
    finally{setBusy(false);setPassphrase("");setConfirm("");}
  }
  return <Card className="space-y-4 p-6">
    <div><h2 className="text-xl font-semibold">Encrypted managed configuration backup</h2><p className="text-sm text-muted-foreground">Back up enabled AI/integration Vault entries and the managed email settings. AES-256-GCM authenticated encryption with a separate passphrase. Does not include Vercel-only credentials, merchant keys, provider-specific email accounts or Supabase bootstrap keys. Production MFA required.</p></div>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    <label className="block text-xs">Backup passphrase (at least 20 characters; keep it offline)<Input type="password" autoComplete="off" disabled={busy} value={passphrase} onChange={e=>setPassphrase(e.target.value)}/></label>
    <label className="block text-xs">Type EXPORT MANAGED CONFIG to export<Input value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label>
    <Button disabled={busy||passphrase.length<20||confirm!=="EXPORT MANAGED CONFIG"} onClick={()=>void run("export")}>Download encrypted backup</Button>
    <div className="space-y-2 border-t pt-4"><h3 className="font-semibold">Restore to this production database</h3><p className="text-xs text-muted-foreground">Preview names and conflicts first. Existing entries are never overwritten. Email settings take effect immediately; credentials are staged disabled. The passphrase is cleared after each request.</p>
      <label className="block text-xs">Select encrypted backup<input type="file" accept=".json,application/json" disabled={busy} onChange={async e=>{const f=e.target.files?.[0];setEnvelope(null);setPlan(null);setError("");try{if(!f||f.size>80000)throw Error("Invalid or oversized backup.");setEnvelope(JSON.parse(await f.text()));}catch{setError("Could not read encrypted backup file.");}e.target.value="";}}/></label>
      {envelope!==null&&<p className="text-xs">Encrypted file loaded.</p>}
      <Button variant="outline" disabled={busy||envelope===null||passphrase.length<20} onClick={()=>void run("preview")}>Preview restore</Button>
      {plan&&<><div className="overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th>Entry</th><th>Status</th><th>Activation</th></tr></thead><tbody>{plan.map(r=><tr key={r.key} className="border-b"><td className="p-2 font-mono">{r.key}</td><td>{r.conflict?"Already exists":"Missing"}</td><td>{r.activation}</td></tr>)}</tbody></table></div><label className="block text-xs">Type RESTORE MISSING CONFIG<Input value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label><Button disabled={busy||passphrase.length<20||confirm!=="RESTORE MISSING CONFIG"||plan.some(p=>p.conflict)} onClick={()=>void run("stage")}>Restore missing entries</Button></>}
    </div>
  </Card>;
}
