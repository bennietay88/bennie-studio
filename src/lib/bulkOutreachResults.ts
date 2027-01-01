export type BulkOutcome = { delivery: "submitted"|"queued-local"|"failed"|"skipped"; remark:string; code?:string };
export type BulkResultRow = {prospectId:string;name:string;email:string;requestId:string;delivery:string;reason?:string;error?:string;remark?:string;code?:string};
const eligibilityCodes=new Set(["OUTREACH_PREVIEW_OR_IMPROVEMENT_REQUIRED","OUTREACH_PREVIEW_IMPROVEMENT_MISMATCH","OUTREACH_SEGMENT_FINDING_MISMATCH","CONTACT_PERMISSION_NOT_VERIFIED","CONTACT_PERMISSION_CONFIRMATION_REQUIRED","CONTACT_SUPPRESSED","CONTACT_CLOSED","CONTACT_CHANNEL_MISSING","CONTACT_NOT_FOUND","OUTREACH_TOO_SOON","OUTREACH_FOLLOW_UP_STAGE_NOT_DUE","OUTREACH_EXTERNAL_EVIDENCE_FORBIDDEN","OUTREACH_OBSERVATION_REQUIRED","OUTREACH_PLACEHOLDER_UNRESOLVED"]);
const noAttemptSharedCodes=new Set(["LOCAL_EXECUTION_NOT_ENABLED","SALES_EXECUTION_MODE_UNAVAILABLE","LOCAL_QUEUE_UNAVAILABLE"]);
const sharedCodes=new Set(["EMAIL_RATE_LIMITED","EMAIL_QUOTA_TRACKER_UNAVAILABLE","EMAIL_DELIVERY_FAILED","OUTREACH_SEND_UNCERTAIN","HOSTINGER_DELIVERY_UNCERTAIN","HOSTINGER_ACCEPTANCE_UNCERTAIN","RESEND_CONFIG_ERROR","RESEND_AUTH_REJECTED","RESEND_SENDER_REJECTED","HOSTINGER_CONFIG_ERROR","HOSTINGER_AUTH_ERROR","SALES_ACCESS_REQUIRED"]);
const messages:Record<string,string>={
  LOCAL_EXECUTION_NOT_ENABLED:"Local execution has not been activated. Complete the hosted release and database cutover before using local outreach.",
  SALES_EXECUTION_MODE_UNAVAILABLE:"Execution settings are unavailable. No delivery attempted.",
  LOCAL_QUEUE_UNAVAILABLE:"Local outreach queue unavailable. No delivery attempted.",
  EMAIL_RATE_LIMITED:"Email provider quota or rate limit reached. Wait for the permitted reset before sending again.",
  EMAIL_QUOTA_TRACKER_UNAVAILABLE:"Email quota tracker unavailable; no provider send attempted.",
  RESEND_CONFIG_ERROR:"Resend is not configured for direct email.",
  RESEND_AUTH_REJECTED:"Resend rejected authentication. Check the configured API key permissions.",
  RESEND_SENDER_REJECTED:"Resend rejected the sender or sending permission. Check the verified domain.",
  HOSTINGER_CONFIG_ERROR:"Hostinger SMTP configuration is unavailable.",
  HOSTINGER_AUTH_ERROR:"Hostinger SMTP authentication failed.",
  EMAIL_RECIPIENT_REJECTED:"Email provider rejected the recipient address. Verify the address before any new send.",
  EMAIL_DELIVERY_FAILED:"Email provider did not confirm acceptance. Check provider logs before retrying.",
  HOSTINGER_DELIVERY_UNCERTAIN:"Hostinger delivery is uncertain. Check provider logs before retrying.",
  HOSTINGER_ACCEPTANCE_UNCERTAIN:"Hostinger did not confirm recipient acceptance. Check provider logs.",
  OUTREACH_SEND_UNCERTAIN:"Previous delivery is uncertain. Reconcile with provider before retrying.",
  OUTREACH_SEND_IN_PROGRESS:"A send for this request is already in progress. Do not duplicate it.",
  SALES_ACCESS_REQUIRED:"Sales authorization is unavailable. Sign in with authorized access.",
  OUTREACH_EXTERNAL_EVIDENCE_FORBIDDEN:"External recipient evidence is not authorized for this recipient/send.",
};
export function formatOutreachRemark(value:unknown):string{
  const text=typeof value==="string"?value.trim().slice(0,500):"";
  return messages[text]||text;
}
export class BulkSendError extends Error{
  constructor(message:string,public status:number,public code?:string){super(message);}
}
export function classifyBulkFailure(error:unknown):{outcome:BulkOutcome;blockRemaining:boolean}{
  const e=error instanceof BulkSendError?error:null;
  const code=e?.code||(e?.status===409&&e.message.startsWith("Local execution has not been activated.")?"LOCAL_EXECUTION_NOT_ENABLED":undefined);
  const skipped=Boolean(code&&(eligibilityCodes.has(code)||noAttemptSharedCodes.has(code)));
  // A recipient-specific failure or unknown transient error must not stop
  // unrelated rows. Quotas, invalid shared provider credentials, and lost
  // authorization must not be bypassed by continuing to submit sends.
  const blockRemaining=Boolean(code&&(sharedCodes.has(code)||noAttemptSharedCodes.has(code)))||e?.status===429||e?.status===401||(e?.status===403&&!skipped)||Boolean(e&&e.status>=500&&code!=="EMAIL_RECIPIENT_REJECTED")||!e;
  const remark=(code&&messages[code])||(e?.message?.trim().slice(0,500))||(e?.status?"Email request failed (HTTP "+e.status+"). Check the provider before retrying.":"Network or unexpected error; delivery is uncertain. Verify provider records before retrying.");
  return {outcome:{delivery:skipped?"skipped":"failed",remark:skipped?remark+" No delivery attempted.":remark,code:code|| (e?"HTTP_"+e.status:"DELIVERY_UNCERTAIN")},blockRemaining};
}
export async function submitOutreachRequest(url:string,token:string,body:unknown){
  const response=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||payload?.success!==true)throw new BulkSendError(typeof payload?.error==="string"?payload.error:"Provider did not confirm the send.",response.status,typeof payload?.code==="string"?payload.code:undefined);
  return payload.queuedLocal===true?"queued-local" as const:"submitted" as const;
}
export async function executeBulkOutreach<T extends {prospectId:string}>(rows:T[],send:(row:T)=>Promise<void|"queued-local"|"submitted">,onStart:(row:T)=>void,onOutcome:(row:T,outcome:BulkOutcome)=>void){
  let blockedBy:BulkOutcome|undefined;
  const results:{row:T;outcome:BulkOutcome}[]=[];
  for(const row of rows){
    let outcome:BulkOutcome;
    if(blockedBy){
      outcome={delivery:"skipped",code:"BATCH_BLOCKED",remark:"Not attempted — shared sending restriction: "+blockedBy.remark};
    }else{
      onStart(row);
      try{const delivery=await send(row);outcome=delivery==="queued-local"?{delivery:"queued-local",remark:"Queued for local worker; no provider acceptance yet."}:{delivery:"submitted",remark:"Provider submission recorded; inbox delivery not yet confirmed."};}
      catch(error){const result=classifyBulkFailure(error);outcome=result.outcome;if(result.blockRemaining)blockedBy=outcome;}
    }
    results.push({row,outcome});onOutcome(row,outcome);
  }
  return results;
}
export function bulkResultsCsv(rows:BulkResultRow[]){
  const cell=(v:unknown)=>{let s=String(v??"");if(/^[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  return [["Prospect ID","Name","Email","Status","Remarks","Code","Request ID"],...rows.map(r=>[r.prospectId,r.name,r.email,r.delivery,r.remark||r.error||r.reason||"",r.code||"",r.requestId])].map(r=>r.map(cell).join(",")).join("\r\n");
}
export function downloadBulkResults(rows:BulkResultRow[],kind:string){
  const url=URL.createObjectURL(new Blob(["\uFEFF",bulkResultsCsv(rows)],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="outreach-"+kind+"-"+new Date().toISOString().slice(0,10)+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export async function persistBulkRemarks(token:string,rows:BulkResultRow[]){
  const records=rows.filter(r=>["submitted","failed","skipped"].includes(r.delivery)).map(r=>({prospectId:r.prospectId,requestId:r.requestId,status:r.delivery,remark:(r.remark||r.error||r.reason||"No additional detail.").slice(0,800),code:r.code&&/^[A-Z0-9_]{1,80}$/.test(r.code)?r.code:null}));
  if(!records.length)return;
  const response=await fetch("/api/admin/prospects/bulk-outreach-remarks",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({records})});
  const result=await response.json().catch(()=>null);
  if(!response.ok||result?.saved!==records.length)throw Error("Some remarks could not be saved. Download the batch report to retain all results.");
}
