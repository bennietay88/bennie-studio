/** Complete bounded scans for aggregate reporting. The API may enforce a smaller
 * page size than requested; an exact first-page count prevents silent truncation.
 * The ordered read is not a transactional snapshot. Fail closed on drift or bounds.
 */
export async function completeRevenueRows<T extends {id:string}>(build:(count:boolean)=>any, maxRows=25000):Promise<{data:T[];error:null}>{
 const data:T[]=[];
 const ids=new Set<string>();
 let expected:number|undefined;
 while(expected===undefined||data.length<expected){
  const page=await build(expected===undefined).order("id",{ascending:true}).range(data.length,data.length+499);
  if(page.error)throw page.error;
  if(expected===undefined){
   if(!Number.isSafeInteger(page.count)||page.count<0||page.count>maxRows)throw Error("REVENUE_COUNT_UNAVAILABLE_OR_LIMIT");
   expected=page.count;
  }
  if(expected===undefined||!Array.isArray(page.data))throw Error("REVENUE_ROWS_UNAVAILABLE");
  if(page.data.length===0&&data.length<expected)throw Error("REVENUE_SCAN_CHANGED");
  for(const row of page.data){
   if(!row.id||ids.has(row.id))throw Error("REVENUE_SCAN_CHANGED");
   ids.add(row.id);data.push(row);
  }
  if(data.length>expected)throw Error("REVENUE_SCAN_CHANGED");
 }
 return {data,error:null};
}
export async function exactRevenueCount(query:any):Promise<number>{
 const result=await query;
 if(result.error)throw result.error;
 if(!Number.isSafeInteger(result.count)||result.count<0)throw Error("REVENUE_COUNT_UNAVAILABLE");
 return result.count;
}
export function missingResponseLeads(leads:any[],tasks:any[]){
 const covered=new Set(tasks.filter(t=>t.task_type==="new_lead_response"&&["open","completed"].includes(t.status)).map(t=>t.lead_id).filter(Boolean));
 return leads.filter(l=>l.status==="new"&&!l.first_response_at&&!covered.has(l.id));
}
export function replyReviewCounts(messages:any[]){
 const inbound=messages.filter(m=>m.direction==="inbound");
 const automatic=inbound.filter(m=>["automatic_reply","delivery_notification"].includes(m.classification)).length;
 const unclassified=inbound.filter(m=>!m.classification||["unknown","manual_review"].includes(m.classification)).length;
 // A classification is not proof of a unique person or a qualified opportunity.
 return {recordedInboundReplies:inbound.length-automatic,automaticInboundReplies:automatic,unclassifiedInboundReplies:unclassified};
}
