import React from "react";
const examples=[
 {sector:"Renovation",title:"Plan your renovation",field:"Project type",options:["Kitchen remodel","Office fit-out","Bathroom upgrade"],detail:"Estimated budget",unit:"USD",stages:["New","Survey booked","Quoted","Won"]},
 {sector:"Packaging",title:"Request a print quote",field:"Product",options:["Die-cut box","Printed sleeve","Shipping carton"],detail:"Quantity",unit:"units",stages:["New","Artwork checked","Quoted","Won"]},
 {sector:"Professional services",title:"Request a consultation",field:"Service",options:["Business advisory","Bookkeeping","Payroll"],detail:"Team size",unit:"people",stages:["New","Call booked","Proposal sent","Won"]},
];
export function WorkflowDemo(){
 const [index,choose]=React.useState(0);
 return <section className="my-14 border-y border-slate-200 py-10" aria-label="Interactive business examples">
 <p className="text-sm font-bold text-blue-700">INTERACTIVE EXAMPLES · SAMPLE DATA</p>
 <h2 className="mt-3">Follow an enquiry from website to dashboard</h2>
 <p className="mt-3">Try a sample request and move it through the sales process. Nothing leaves this page. Switching examples resets the demo.</p>
 <div className="my-6 flex flex-wrap gap-2">{examples.map((e,i)=><button key={e.sector} type="button" aria-pressed={index===i} onClick={()=>choose(i)} className={"rounded-full border px-4 py-2 "+(index===i?"bg-blue-700 text-white":"bg-white text-slate-800")}>{e.sector}</button>)}</div>
 <Example key={index} data={examples[index]}/></section>;
}
function Example({data:d}:{data:typeof examples[number]}){
 const [dashboard,show]=React.useState(false);
 const [rows,update]=React.useState([{item:d.options[1],size:120,stage:1},{item:d.options[2],size:40,stage:3}]);
 return <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-8">
 <div className="mb-5 flex flex-wrap gap-5">{["View website","Explore dashboard"].map((v,i)=><button key={v} type="button" className="underline aria-pressed:font-bold" aria-pressed={dashboard===!!i} onClick={()=>show(!!i)}>{v}</button>)}</div>
 {dashboard?<div><h3>{d.sector} · {rows.length} enquiries · {rows.filter(r=>r.stage===3).length} won</h3>
 {rows.map((r,i)=><div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4" key={i}><div><strong>{r.item}</strong><p>{d.detail} · {r.size} {d.unit}</p></div>
 <select className="rounded border p-2" aria-label={"Status for "+r.item+" "+(i+1)} value={r.stage} onChange={e=>{const stage=Number(e.target.value);update(rows.map((v,j)=>i===j?{...v,stage}:v))}}>{d.stages.map((v,j)=><option key={v} value={j}>{v}</option>)}</select></div>)}</div>:
 <form className="grid max-w-xl gap-5" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);update([{item:String(f.get("item")),size:Number(f.get("size")),stage:0},...rows].slice(0,25));show(true)}}>
 <h3>{d.title}</h3><label>{d.field}<select name="item" className="mt-2 block w-full rounded border bg-white p-3">{d.options.map(o=><option key={o}>{o}</option>)}</select></label>
 <label>{d.detail} ({d.unit})<input className="mt-2 block w-full rounded border bg-white p-3" name="size" type="number" min={1} max={10000000} required defaultValue={d.unit==="USD"?15000:d.unit==="units"?500:8}/></label>
 <button className="justify-self-start rounded-full bg-blue-700 px-5 py-3 text-white">Add sample enquiry</button></form>}
 </div>
}
