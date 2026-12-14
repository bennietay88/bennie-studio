import React from "react";
import {Button} from "./ui/button";
export type ProductionPreviewPage={slug:string;title:string;html:string};
export function ProductionPreview({pages}:{pages:ProductionPreviewPage[]}){
 const [page,setPage]=React.useState("home"),[mobile,setMobile]=React.useState(false);
 const current=pages.find(x=>x.slug===page)||pages[0];
 if(!current)return null;
 return <div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><label className="text-xs">Page <select className="rounded border p-2" value={current.slug} onChange={e=>setPage(e.target.value)}>{pages.map(p=><option value={p.slug} key={p.slug}>{p.title}</option>)}</select></label><Button size="sm" variant="outline" aria-pressed={mobile} onClick={()=>setMobile(v=>!v)}>{mobile?"Switch to desktop":"Switch to mobile"}</Button></div><iframe title={"Website draft — "+current.title} sandbox="" referrerPolicy="no-referrer" srcDoc={current.html} className="mx-auto block rounded border bg-white" style={{height:560,width:mobile?"min(100%,375px)":"100%"}}/><p className="text-xs text-slate-500">Static preview of this generated revision. Page switching is above; WordPress navigation, plugins and integrations must be tested after installation.</p></div>;
}
