import React from "react";
import {customServiceGroups} from "../../lib/customServiceCatalogue";
import {defaults, offers, rateKey, validRates, type Rates, type Rate} from "../../lib/serviceRates";
import {ratesChanged} from "../../lib/useServiceRates";
import {Button} from "../ui/button";
import {Card,CardContent,CardHeader,CardTitle} from "../ui/card";
import {Input} from "../ui/input";

type Row = {record_key:string; revision:number; data:{live:Rates;draft:Rates|null}};
type Request = <T>(path:string,method?:string,body?:unknown)=>Promise<T>;
const path="/api/owner-operations/records";
const display=(r:Rate)=>"$"+r.usd.toLocaleString("en-US")+" · "+(r.myr ? "RM "+r.myr+(r.max?"–"+r.max:""):"MYR by quote");
const fields = [["usd","USD from"],["myr","MYR from"],["max","MYR to"]] as const;

export function ServiceRateEditor({api}:{api:Request}){
  const [row,setRow]=React.useState<Row|null>(null);
  const [book,setBook]=React.useState(defaults);
  const [busy,setBusy]=React.useState(true);
  const [message,setMessage]=React.useState("");
  const [error,setError]=React.useState("");
  const [group,setGroup]=React.useState(0);
  const [preview,setPreview]=React.useState(false);
  function accept(next:Row){
    setRow(next);
    setBook(next.data.draft ?? next.data.live);
  }
  async function run(action:"load"|"draft"|"published"){
    if(action==="published"&&!window.confirm("Publish the reviewed USD and MYR service rates? Existing agreements and managed billing stay unchanged."))return;
    setBusy(true);setError("");setMessage("");
    try {
      if(action==="load"){
        const {records}=await api<{records:Row[]}>(path+"?workspace=studio&recordType=catalogue_item&recordKey="+rateKey);
        accept(records.find(r=>r.record_key===rateKey) ?? {record_key:rateKey,revision:0,data:{live:defaults,draft:null}});
        setPreview(false);
      } else {
        const {record}=await api<{record:Row}>(path,"POST",{
          workspace:"studio",recordType:"catalogue_item",recordKey:rateKey,title:"Service quote rates",
          status:action,expectedRevision:row!.revision,data:action==="draft"?{draft:book}:{}
        });
        accept(record);
        setPreview(action==="draft");
        setMessage(action==="draft"?"Draft saved. Review all changes below.":"Published. New quotes use the updated service rates.");
        if(action==="published")window.dispatchEvent(new Event(ratesChanged));
      }
    } catch(e){setError(e instanceof Error?e.message:"Rates unavailable");}
    finally{setBusy(false);}
  }
  React.useEffect(()=>{void run("load");},[]);
  const live=row?.data.live ?? defaults;
  const saved=row?.data.draft ?? live;
  const changes=offers.filter(({id})=>fields.some(([key])=>book[id][key]!==live[id][key]));
  const dirty=offers.some(({id})=>fields.some(([key])=>book[id][key]!==saved[id][key]));
  const valid=validRates(book);
  return <Card><CardHeader>
    <CardTitle>Service quote prices</CardTitle>
    <p className="text-sm text-muted-foreground">Customers see USD starting prices. MYR is a separate quote guide. Leave both MYR fields empty for a written quote. Care prices are monthly.</p>
  </CardHeader><CardContent className="space-y-4">
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {message&&<p role="status" className="text-green-700">{message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" disabled={busy} onClick={()=>{if(!dirty||window.confirm("Discard unsaved edits and reload?"))void run("load");}}>Reload rates</Button>
      {row&&<span className="text-sm">{dirty?"Unsaved edits":row.data.draft?"Saved draft":"Published"} · {changes.length} changes</span>}
    </div>
    {row&&<>
      {!preview&&<>
        <div className="flex flex-wrap gap-2">{customServiceGroups.map((g,i)=>
          <Button key={g.id} aria-pressed={group===i} variant={group===i?"default":"outline"} onClick={()=>setGroup(i)}>{g.title}</Button>)}</div>
        {customServiceGroups[group].services.map(({id,name})=>
          <div key={id} className="grid gap-3 border-b pb-3 lg:grid-cols-2 lg:items-center">
            <div><strong>{name}</strong><p className="text-sm text-muted-foreground">Live · {display(live[id])}</p></div>
            <div className="grid grid-cols-3 gap-2">{fields.map(([key,label])=>
              <label className="text-xs" key={key}>{label}<Input type="number" min="1" step="1" disabled={busy}
                aria-label={name+" "+label} value={book[id][key]??""} onChange={event=>{
                  const value=event.target.value;
                  setBook({...book,[id]:{...book[id],[key]:value===""?null:Number(value)}});
                  setMessage("");
                }}/></label>)}</div>
          </div>)}
      </>}
      {!valid&&<p role="alert">Enter positive whole amounts up to 10 million. Each upper amount must exceed the corresponding starting price. Check all three groups.</p>}
      {preview&&changes.map(({id,name})=><div key={id} className="rounded-lg border p-3">
        <strong>{name}</strong><p>Live · {display(live[id])}</p><p className="font-semibold text-blue-700">Proposed · {display(book[id])}</p>
      </div>)}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy||!valid||!changes.length} onClick={()=>setPreview(!preview)}>{preview?"Edit rates":"Preview changes"}</Button>
        <Button disabled={busy||!valid||!dirty} onClick={()=>void run("draft")}>Save draft</Button>
        {preview&&<Button disabled={busy||dirty||!row.data.draft||!changes.length} onClick={()=>void run("published")}>Publish service prices</Button>}
      </div>
    </>}
  </CardContent></Card>;
}
