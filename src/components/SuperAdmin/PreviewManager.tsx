import React,{useState} from "react";
import {supabase} from "../../lib/supabase";
import {Dialog,DialogContent,DialogTitle} from "../ui/dialog";
import {Button} from "../ui/button";
const Inspection=React.lazy(()=>import("../StaffInspection"));

type Row={id:string;name:string;prospect:string;stage:string;converted?:string;url:string;expires:string;viewed?:string;everViewed?:string;revoked?:string;revision:string;bytes:number};
function state(r:Row){
  return r.converted?"Converted":r.revoked?"Revoked":Date.parse(r.expires)<=Date.now()?"Expired":r.viewed?"Viewed":"Unopened";
}
async function request(act:string,r?:Row){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session) throw Error("Sign in again.");
  const response=await fetch("/api/admin/preview-manager",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
    body:JSON.stringify({act,target:r?.id,revision:r?.revision,confirmed:true})});
  if(!response.ok) throw Error(response.status===409?"Preview changed or protected. Refresh the list.":"Could not access previews. Check your session.");
  return response.json();
}
export function PreviewManager({local,convert}:{local:boolean;convert:(p:any)=>void}){
  const handoff=new URLSearchParams(location.search).get("convertPreview");
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,notify]=useState("");
  const [rows,setRows]=useState<Row[]>([]),[query,search]=useState(handoff||""),[filter,select]=useState("All");
  const [detail,show]=useState<any>(null);
  async function run(act:string,r?:Row){
    if(busy)return;
    const warnings:Record<string,string>={delete:"Permanently remove this unused website draft? CRM history stays.",revoke:"Disable the public link immediately?",renew:"Replace the link? The old URL will stop working. No email will be sent."};
    if(warnings[act]&&!confirm(r?.name+" — "+warnings[act]))return;
    setBusy(true);notify("");
    try{
      if(act==="copy"&&r){await navigator.clipboard.writeText(r.url);notify("Link copied.");return;}
      const result=await request(act,r);
      if(act==="inspect"){show({...result,row:r});return;}
      setRows(act==="list"?result:await request("list"));
      if(r)notify("Updated "+r.name);
    }catch(e){notify((e as Error).message);}
    finally{setBusy(false);}
  }
  function start(){setOpen(true);show(null);void run("list");}
  React.useEffect(()=>{if(handoff)start();},[]);
  const visible=rows.filter(r=>(filter==="All"||state(r)===filter)&&(r.name+" "+r.id+" "+r.prospect).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <Button variant="outline" onClick={start}>Manage previews</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-[96vw] w-[1120px] max-h-[92dvh] overflow-y-auto">
      <DialogTitle>Website previews</DialogTitle>
      <div role="status">{busy?"Loading…":message}</div>
      {detail?<><div className="flex flex-wrap gap-3 items-center">
        <Button variant="outline" onClick={()=>show(null)}>Back to links</Button>
        <strong>{detail.row.name}</strong> · Staff view · No view recorded
        {!detail.row.converted&&<Button onClick={()=>{
          if(local){window.open("https://app.bennietay.com/admin/prospect_explorer?convertPreview="+encodeURIComponent(detail.row.id),"_blank","noopener,noreferrer");return;}
          setOpen(false);convert({...detail.contact,previewLeadId:detail.row.id,previewRevision:detail.row.revision});
        }}>{local?"Continue in Studio":"Convert this design"}</Button>}
      </div><p>Review copy, proof, imagery and contact details before launch. Conversion creates a customer draft.</p>
      <React.Suspense fallback="Loading design…"><Inspection website={detail.site}/></React.Suspense></>:<>
      <div className="flex flex-wrap gap-3"><input aria-label="Search previews" className="border rounded-lg p-2" placeholder="Search business" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Preview status" value={filter} onChange={e=>select(e.target.value)}>{["All","Unopened","Viewed","Expired","Revoked","Converted"].map(f=><option key={f}>{f}</option>)}</select>
      <Button variant="outline" disabled={busy} onClick={()=>{search("");select("All");start();}}>Refresh all</Button></div>
      <p>{visible.length} designs · {Math.ceil(visible.reduce((n,r)=>n+r.bytes,0)/1024)} KB of pages and themes. Unused drafts are removed 14 days after expiry. Viewed and converted drafts are protected.</p>
      {visible.map(r=>{
        const inactive=["Expired","Revoked"].includes(state(r));
        return <section key={r.id} className="border-t py-3 flex flex-wrap gap-2 items-center">
          <div className="mr-auto"><strong>{r.name}</strong> · {state(r)}<p className="text-sm">{r.stage} · Expiry {new Date(r.expires).toLocaleString()}</p></div>
          {["inspect",...r.converted?[]:inactive?["renew",...r.everViewed?[]:["delete"]]:["copy","revoke"]].map(act=><Button key={act} variant="outline" disabled={busy} onClick={()=>run(act,r)} className="capitalize">{act}</Button>)}
        </section>;
      })}</>}
    </DialogContent></Dialog>
  </>;
}
