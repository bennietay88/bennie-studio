import {productionVariants} from "../../lib/premiumProductionDesign";
import React from "react";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {Textarea} from "../ui/textarea";
import type {ProductionPlan} from "../../lib/customProductionPlan";
type Page=ProductionPlan["pages"][number];
type Section=Page["sections"][number];
export function editableProductionPlan(text:string):ProductionPlan|null{
 try{const p=JSON.parse(text);if(!p||typeof p!=="object"||!Array.isArray(p.pages)||!p.pages.length||p.pages.some((x:any)=>!x||typeof x.slug!=="string"||!Array.isArray(x.sections)||x.sections.some((s:any)=>!s||!["hero","text","cards","faq","contact","image"].includes(s.kind)||(["cards","faq"].includes(s.kind)&&!Array.isArray(s.items)))))return null;return p;}catch{return null;}
}
const fresh=(kind:Section["kind"]):Section=>{
 if(kind==="hero")return {kind,title:"",body:"",cta:"Discuss your requirements"};
 if(kind==="contact")return {kind,title:"Get in touch",body:"",cta:"Email us"};
 if(kind==="cards"||kind==="faq")return {kind,title:"",items:[{title:"",body:""}]};
 if(kind==="image")return {kind,title:"",body:"",image:"",alt:""};
 return {kind:"text",title:"",body:""};
};
export function ProductionPlanEditor({value,onChange,disabled}:{value:string;onChange:(v:string)=>void;disabled:boolean}){
 const [pageIndex,setPageIndex]=React.useState(0),[addKind,setAddKind]=React.useState<Section["kind"]>("text");
 const plan=editableProductionPlan(value);if(!plan)return null;
 const pi=Math.min(pageIndex,plan.pages.length-1),page=plan.pages[pi];
 const update=(p:ProductionPlan)=>onChange(JSON.stringify(p,null,2));
 const patchPage=(v:Partial<Page>)=>update({...plan,pages:plan.pages.map((p,i)=>i===pi?{...p,...v}:p)});
 const patchSection=(index:number,v:Partial<Section>)=>patchPage({sections:page.sections.map((s,i)=>i===index?{...s,...v} as Section:s)});
 const move=(index:number,direction:number)=>{const n=index+direction;if(n<0||n>=page.sections.length)return;const sections=page.sections.slice();[sections[index],sections[n]]=[sections[n],sections[index]];patchPage({sections});};
 const addPage=()=>{let n=plan.pages.length+1;while(plan.pages.some(p=>p.slug==="page-"+n))n++;update({...plan,pages:[...plan.pages,{slug:"page-"+n,title:"",description:"",sections:[fresh("text")]}]});setPageIndex(plan.pages.length);};
 return <details className="rounded border p-3" open><summary className="cursor-pointer font-semibold text-sm">Visual content and component editor</summary><div className="space-y-3 pt-3">
 <div className="flex flex-wrap gap-3"><label className="text-xs">Primary colour <input type="color" value={plan.primary} disabled={disabled} onChange={e=>update({...plan,primary:e.target.value})}/></label><label className="text-xs">Accent colour <input type="color" value={plan.accent} disabled={disabled} onChange={e=>update({...plan,accent:e.target.value})}/></label><label className="text-xs">Style <select className="rounded border p-2" value={plan.style} disabled={disabled} onChange={e=>update({...plan,style:e.target.value as ProductionPlan["style"]})}><option value="editorial">Editorial</option><option value="modern">Contemporary</option><option value="minimal">Minimal</option></select></label></div>
 <div className="flex flex-wrap gap-2"><select className="rounded border p-2" aria-label="Edit page" value={pi} onChange={e=>setPageIndex(Number(e.target.value))}>{plan.pages.map((p,i)=><option value={i} key={i}>{p.title||p.slug}</option>)}</select><Button size="sm" variant="outline" disabled={disabled||plan.pages.length>=12} onClick={addPage}>Add page</Button><Button size="sm" variant="outline" disabled={disabled||pi===0||page.slug==="contact"||plan.pages.length<=2} onClick={()=>{update({...plan,pages:plan.pages.filter((_,i)=>i!==pi)});setPageIndex(0);}}>Remove page</Button></div>
 <div className="grid gap-2 sm:grid-cols-2"><label className="space-y-1 text-xs">Page title<Input value={page.title??""} disabled={disabled} onChange={e=>patchPage({title:e.target.value})}/></label><label className="space-y-1 text-xs">Page slug<Input value={page.slug} disabled={disabled||pi===0||page.slug==="contact"} onChange={e=>patchPage({slug:e.target.value})}/></label></div>
 <label className="block space-y-1 text-xs">SEO description<Input value={page.description??""} maxLength={160} disabled={disabled} onChange={e=>patchPage({description:e.target.value})}/></label>
 {page.sections.map((s,i)=><article key={i} className="space-y-2 rounded border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-sm">{i+1}. {s.kind}</p><div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" disabled={disabled||i===0} onClick={()=>move(i,-1)}>Up</Button><Button size="sm" variant="outline" disabled={disabled||i===page.sections.length-1} onClick={()=>move(i,1)}>Down</Button><Button size="sm" variant="outline" disabled={disabled||page.sections.length<=1} onClick={()=>patchPage({sections:page.sections.filter((_,j)=>j!==i)})}>Remove</Button></div></div>
 <label className="block space-y-1 text-xs">Approved component composition<select className="rounded border p-2" value={s.layout||""} disabled={disabled} onChange={e=>patchSection(i,{layout:e.target.value||undefined})}><option value="">Default layout</option>{productionVariants(s.kind).map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label><label className="block space-y-1 text-xs">Heading<Input value={s.title??""} disabled={disabled} onChange={e=>patchSection(i,{title:e.target.value})}/></label>
 {"body" in s&&<label className="block space-y-1 text-xs">Content<Textarea value={s.body??""} disabled={disabled} onChange={e=>patchSection(i,{body:e.target.value})}/></label>}
 {"cta" in s&&<label className="block space-y-1 text-xs">Email call-to-action<Input value={s.cta??""} disabled={disabled} onChange={e=>patchSection(i,{cta:e.target.value})}/></label>}
 {(s.kind==="hero"||s.kind==="image")&&<div className="grid gap-2 sm:grid-cols-2"><label className="space-y-1 text-xs">Approved public HTTPS image URL<Input value={s.image??""} disabled={disabled} onChange={e=>patchSection(i,{image:s.kind==="hero"&&!e.target.value?undefined:e.target.value})}/></label><label className="space-y-1 text-xs">Image description / alt text<Input value={s.alt??""} disabled={disabled} onChange={e=>patchSection(i,{alt:s.kind==="hero"&&!e.target.value?undefined:e.target.value})}/></label></div>}
 {"items" in s&&<div className="space-y-2">{s.items.map((item,j)=><div key={j} className="space-y-1 rounded border p-2"><Input aria-label={"Item "+(j+1)+" title"} value={item.title??""} disabled={disabled} onChange={e=>patchSection(i,{items:s.items.map((x,k)=>k===j?{...x,title:e.target.value}:x)})}/><Textarea aria-label={"Item "+(j+1)+" body"} value={item.body??""} disabled={disabled} onChange={e=>patchSection(i,{items:s.items.map((x,k)=>k===j?{...x,body:e.target.value}:x)})}/><Button size="sm" variant="outline" disabled={disabled||s.items.length<=1} onClick={()=>patchSection(i,{items:s.items.filter((_,k)=>k!==j)})}>Remove item</Button></div>)}<Button size="sm" variant="outline" disabled={disabled||s.items.length>=8} onClick={()=>patchSection(i,{items:[...s.items,{title:"",body:""}]})}>Add item</Button></div>}
 </article>)}
 <div className="flex flex-wrap gap-2"><select className="rounded border p-2" aria-label="New section type" value={addKind} onChange={e=>setAddKind(e.target.value as Section["kind"])}>{["hero","text","cards","faq","image","contact"].map(k=><option key={k}>{k}</option>)}</select><Button variant="outline" disabled={disabled||page.sections.length>=12} onClick={()=>patchPage({sections:[...page.sections,fresh(addKind)]})}>Add reusable component</Button></div><p className="text-xs text-slate-500">Refresh preview and QA after edits. Empty fields or invalid structure must be fixed before saving a build.</p></div></details>;
}
