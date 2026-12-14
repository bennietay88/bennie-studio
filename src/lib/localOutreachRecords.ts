/** Normalize different CRM payloads before rendering any local record list. */
export type LocalRecordKind="followups"|"inbox"|"history";
export type LocalRecord={id:string;prospectId:string|null;title:string;detail:string;body:string;error:string};
function object(value:unknown):Record<string,unknown>|null{
 return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
function text(value:unknown){return typeof value==="string"?value:"";}
function date(value:unknown){
 const raw=text(value);
 if(!raw)return "No due date";
 const parsed=new Date(raw);
 return Number.isFinite(parsed.getTime())?parsed.toLocaleString():"Invalid due date";
}
export function normalizeLocalRecords(kind:LocalRecordKind,value:unknown):LocalRecord[]{
 if(!Array.isArray(value))throw Error("Unexpected CRM response. Refresh this page.");
 const records:LocalRecord[]=[];
 for(const item of value){
  const row=object(item);
  if(!row)continue;
  if(kind==="inbox"){
   const reply=object(row.latestReply),prospect=object(row.prospect);
   if(!reply||!text(reply.id))continue;
   records.push({id:text(reply.id),prospectId:text(prospect?.id)||text(reply.prospect_id)||null,title:text(prospect?.name)||"Prospect",detail:text(reply.classification)||"Reply",body:text(reply.body_text)||text(reply.preview),error:""});
  }else{
   const id=text(row.id);
   if(!id)continue;
   // The projections differ; reject rows from the other tabs.
   if(kind==="followups"&&!text(row.task_type))continue;
   if(kind==="history"&&!text(row.status))continue;
   records.push({id,prospectId:text(row.prospect_id)||null,title:text(row.title)||text(row.subject)||(kind==="followups"?"Follow-up":"Email"),detail:kind==="followups"?text(row.task_type)+" · "+date(row.due_at):(text(row.status)||"Unknown")+" · "+(text(row.delivery_state)||"Unconfirmed"),body:"",error:kind==="history"?text(row.error):""});
  }
 }
 return records;
}
