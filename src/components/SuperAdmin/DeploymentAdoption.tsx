import {useState} from "react";
import {supabase} from "../../lib/supabase";
import {Card} from "../ui/card";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
type Row={key:string;kind:string;status:"existing"|"available"|"invalid"|"absent";activation:string};
type InventoryRow={key:string;type:string;secret:boolean;configured:boolean;managed:boolean};
const bootstrap=["VITE_SUPABASE_URL","VITE_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","CRON_SECRET"];
async function request(path:string,body:unknown){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again.");
 const r=await fetch("/api/admin/environment-manager/portable/"+path,{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||!data)throw Error(data?.error||"Configuration operation unavailable.");
 return data;
}
function saveTemplate(name:string,lines:string[]){
 const u=URL.createObjectURL(new Blob([lines.join("\n")+"\n"],{type:"text/plain"}));
 const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
export default function DeploymentAdoption({rows,production,onChanged}:{rows:InventoryRow[];production:boolean;onChanged:()=>void}){
 const [plan,setPlan]=useState<Row[]|null>(null),[confirm,setConfirm]=useState(""),[resendConfirm,setResendConfirm]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const configured=rows.filter(r=>r.configured),managed=configured.filter(r=>r.managed),remaining=configured.filter(r=>!r.managed);
 async function run(mode:"preview"|"stage"|"resend"){
  setBusy(true);setError("");setNotice("");
  try{
   if(mode==="resend"){
    const result=await request("adopt-resend",{confirm:resendConfirm});
    setNotice(result.status==="already_staged"?"The migrated Resend account already exists. Review it and its purpose assignments in Email Provider Settings.":"Resend fallback staged in an unassigned encrypted account. Review and assign its purposes in Email Provider Settings. No email sent.");
   }else{
    const result=await request("adopt-deployment",{mode,...(mode==="stage"?{confirm}:{})});
    setPlan(mode==="preview"?result.rows:null);
    if(mode==="stage")setNotice(result.count+" entries adopted. Credentials remain disabled until verified and activated; existing settings and fallbacks are preserved.");
   }
   if(mode!=="preview")onChanged();
  }catch(e){setError(e instanceof Error?e.message:"Adoption unavailable.");if(mode!=="resend")setPlan(null);}
  finally{setBusy(false);setConfirm("");setResendConfirm("");}
 }
 return <Card className="space-y-4 p-6">
  <div><h2 className="text-xl font-semibold">Hosting portability · adopt current configuration</h2><p className="text-sm text-muted-foreground">Copy supported values directly from this running server into the existing encrypted stores. Production MFA required. No credentials displayed, no automatic host-variable deletion, no email or payment initiated.</p></div>
  <div className="grid gap-2 sm:grid-cols-3">{[["Known variables present",configured.length],["Present with managed override",managed.length],["Present without managed override",remaining.length]].map(([label,n])=><div key={String(label)} className="rounded border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-semibold">{n}</p></div>)}</div>
  <p className="text-xs text-muted-foreground">Inventory reflects known keys available to the current process, not a complete provider-side scan. A managed override is not proof a deployment fallback can be removed.</p>
  {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
  <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy||!production} onClick={()=>void run("preview")}>Preview values eligible for adoption</Button><Button variant="outline" onClick={()=>saveTemplate("bennie-minimum-connection.env.example",["# Minimum connection/scheduler template, not a complete production environment.",...bootstrap.map(k=>k+"="),"# Non-Vercel production configuration subsystem only:","# NODE_ENV=production","# APP_CONFIG_PROFILE=production","# Keep all remaining deployment dependencies until acceptance."])}>Export minimum connection template</Button><Button variant="outline" onClick={()=>saveTemplate("bennie-retained-production.env.example",["# Known present variables. Retain fallbacks until verified and independently removable.",...configured.map(r=>(r.managed?"# Managed candidate; retain for now: ":"# Retain / review: ")+r.key+"\n"+r.key+"=")])}>Export retained variables</Button></div>
  {plan&&<><div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Variable</th><th>Status</th><th>After adoption</th></tr></thead><tbody>{plan.map(r=><tr className="border-b" key={r.key}><td className="p-2 font-mono">{r.key}</td><td>{r.status==="existing"?"Already stored":r.status==="available"?"Ready to adopt":r.status==="invalid"?"Format requires review":"Not configured"}</td><td className="text-xs">{r.activation}</td></tr>)}</tbody></table></div><label className="block text-xs">Type ADOPT DEPLOYMENT CONFIG<Input value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy}/></label><Button disabled={busy||!production||confirm!=="ADOPT DEPLOYMENT CONFIG"||!plan.some(r=>r.status==="available")} onClick={()=>void run("stage")}>Adopt all available values</Button></>}
  <div className="space-y-2 border-t pt-4"><h3 className="font-semibold">Resend sending account</h3><p className="text-sm text-muted-foreground">Resend uses a separate encrypted provider account and purpose assignments. Stage the current key and sender without replacing an existing account or changing routing; then verify and assign transactional and sales purposes.</p><label className="block text-xs">Type STAGE RESEND FALLBACK<Input value={resendConfirm} onChange={e=>setResendConfirm(e.target.value)} disabled={busy}/></label><Button variant="outline" disabled={busy||!production||resendConfirm!=="STAGE RESEND FALLBACK"} onClick={()=>void run("resend")}>Stage Resend provider account</Button></div>
  <div className="rounded border p-3 text-sm space-y-1"><p className="font-semibold">Before deleting any host variable</p><p>Activate staged credentials in the existing Vault panels, verify provider identity and real workflow acceptance, and export the encrypted managed backup. Resend/Hostinger accounts remain in the database provider stores. Keep bootstrap credentials, cron authentication, host-specific identifiers and build/feature settings until separately proven removable. A different hosting provider still needs its routing, scheduling and deployment acceptance configured.</p></div>
 </Card>;
}
