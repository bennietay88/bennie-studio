import {useState} from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {Dialog,DialogContent,DialogTitle} from "../ui/dialog";

type Pair={keeper:string;duplicate:string;revision:string;reason:string;eligible:boolean;
 keeper_name:string;duplicate_name:string;keeper_email:string;duplicate_email:string;keeper_domain:string;duplicate_domain:string;keeper_stage:string;duplicate_stage:string};

async function request(body:object){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw Error("Sign in again.");
 const res=await fetch("/api/admin/prospect-duplicates",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify(body)});
 if(!res.ok)throw Error(res.status===403?"Active super admin access is required.":res.status===409?"Record protected or changed. Refresh and review again.":"Unable to load duplicate review.");
 return res.json();
}

export function DuplicateReview({refresh}:{refresh:()=>Promise<unknown>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [offset,setOffset]=useState(0),[more,setMore]=useState(false),[rows,setRows]=useState<Pair[]>([]);
 async function review(start:number,pair?:Pair){
  if(busy)return;
  if(pair&&!window.confirm(`Keep ${pair.keeper_name} (${pair.keeper}) and archive ${pair.duplicate_name} (${pair.duplicate}) as a duplicate? Missing industry and location will be filled and notes appended. Contact permissions stay unchanged.`))return;
  setOpen(true);setBusy(true);setMessage("");setRows([]);
  try{
   if(pair){
    await request({action:"merge",keep:pair.keeper,duplicate:pair.duplicate,revision:pair.revision,confirmed:true});
    void refresh();
   }
   const result=await request({action:"review",offset:start});
   setRows(result.rows);setMore(result.more);setOffset(start);
   setMessage((pair?"Merged. ":"")+(result.rows.length?"":"No duplicate candidates on this page."));
  }catch(e){setMessage((e as Error).message);}
  finally{setBusy(false);}
 }
 return <><Button variant="outline" onClick={()=>review(0)}>Review duplicates</Button>
 <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
 <DialogTitle>Review CRM duplicates</DialogTitle>
 <p>Each row shows a possible merge direction. Only unused records with matching identity can be archived. History and consent stay on their original records.</p>
 <p role="status">{busy?"Checking records…":message}</p>
 {rows.map(row=><section key={row.revision} className="space-y-3 border-t py-4 text-sm">
 <strong>Match by {row.reason}</strong>
 <div className="grid gap-3 sm:grid-cols-2">{(["keeper","duplicate"] as const).map(key=><div key={key} className="break-words rounded-lg bg-slate-50 p-3 text-slate-900">
 <strong>{key==="keeper"?"Keep":"Archive"} · {row[`${key}_name`]}</strong>
 <p>{row[`${key}_email`]}</p><p>{row[`${key}_domain`]}</p><p>{row[`${key}_stage`]} · ID {row[key].slice(-8)}</p>
 </div>)}</div>
 {row.eligible?<Button disabled={busy} onClick={()=>review(0,row)}>Review and merge</Button>:<p>Review only. Identity, ownership, activity or consent prevents this merge.</p>}
 </section>)}
 <div className="flex gap-2"><Button disabled={busy||offset===0} onClick={()=>review(offset-25)}>Previous</Button><Button disabled={busy} onClick={()=>review(0)}>Refresh</Button><Button disabled={busy||!more} onClick={()=>review(offset+25)}>Next</Button></div>
 </DialogContent></Dialog></>;
}
