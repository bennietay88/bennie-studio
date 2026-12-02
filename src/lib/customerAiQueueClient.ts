// Optional paid-queue client. Callers must retain the original request_id when retrying
// an ambiguous enqueue. Never fall back to synchronous generation after enqueue.
export class CustomerAiQueueHttpError extends Error {
 constructor(public status:number, message?:string){super(message||"AI_QUEUE_HTTP_"+status);}
}
export type CustomerAiQueueStatus = {id:string;requestId:string;status:"queued"|"processing"|"completed"|"failed"|"cancelled"|"refund_pending"|"expired";result:Record<string,unknown>|null;error:string|null;createdAt?:string;completedAt?:string|null;featureKey?:string};
export async function enqueueCustomerAi(input:Record<string,unknown>,accessToken:string,signal?:AbortSignal):Promise<CustomerAiQueueStatus>{
 const response=await fetch("/api/ai/generate-async",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+accessToken},body:JSON.stringify(input),signal,cache:"no-store"});
 if(!response.ok)throw new CustomerAiQueueHttpError(response.status, (await response.json().catch(()=>({})))?.error);
 return response.json();
}
export async function getCustomerAiRequest(id:string,accessToken:string,signal?:AbortSignal):Promise<CustomerAiQueueStatus>{
 const response=await fetch("/api/ai/requests/"+encodeURIComponent(id),{headers:{authorization:"Bearer "+accessToken},signal,cache:"no-store"});
 if(!response.ok)throw new CustomerAiQueueHttpError(response.status, (await response.json().catch(()=>({})))?.error);
 return response.json();
}
export async function cancelCustomerAiRequest(id:string,accessToken:string):Promise<CustomerAiQueueStatus>{
 const response=await fetch("/api/ai/requests/"+encodeURIComponent(id)+"/cancel",{method:"POST",headers:{authorization:"Bearer "+accessToken},cache:"no-store"});
 if(!response.ok)throw new CustomerAiQueueHttpError(response.status, (await response.json().catch(()=>({})))?.error);
 return response.json();
}

export async function isCustomerAiQueueAvailable(accessToken:string,signal?:AbortSignal):Promise<boolean>{
 const response=await fetch("/api/ai/queue-capability",{headers:{authorization:"Bearer "+accessToken},cache:"no-store",signal});
 // Explicit disabled response or old release without the capability route.
 if(response.status===404)return false;
 if(!response.ok)throw new CustomerAiQueueHttpError(response.status);
 const body=await response.json();
 if(typeof body.enabled!=="boolean")throw new Error("AI_QUEUE_CAPABILITY_INVALID");
 return body.enabled;
}
const delay=(ms:number,signal?:AbortSignal)=>new Promise<void>((resolve,reject)=>{
 if(signal?.aborted){reject(signal.reason||new Error("AI_WAIT_CANCELLED"));return;}
 const abort=()=>{clearTimeout(timer);reject(signal?.reason||new Error("AI_WAIT_CANCELLED"));};
 const timer=setTimeout(()=>{signal?.removeEventListener("abort",abort);resolve();},ms);
 signal?.addEventListener("abort",abort,{once:true});
});
const retryable=(error:unknown)=>!(error instanceof CustomerAiQueueHttpError)||[408,429,500,502,503,504].includes(error.status);
export async function runCustomerAiQueued(
 payload:Record<string,unknown>, token:()=>Promise<string>,
 options:{signal?:AbortSignal;onQueued?:(id:string)=>void;wait?:typeof delay;maxPolls?:number}={},
):Promise<Record<string,unknown>>{
 const wait=options.wait||delay;
 let job:CustomerAiQueueStatus|undefined;
 // Same request_id on every enqueue retry; no alternate paid route.
 for(let attempt=0;attempt<3;attempt++){
  try{job=await enqueueCustomerAi(payload,await token(),options.signal);break;}
  catch(error){if(options.signal?.aborted||!retryable(error)||attempt===2)throw error;await wait(1000*(attempt+1),options.signal);}
 }
 if(!job||job.requestId!==payload.request_id||!job.id)throw new Error("AI_QUEUE_IDENTITY_INVALID");
 const id=job.id;
 options.onQueued?.(id);
 for(let attempt=0;attempt<=(options.maxPolls??36);attempt++){
  if(job.status==="completed"&&job.result)return job.result;
  if(["failed","cancelled","expired","refund_pending"].includes(job.status)){
   throw new Error(job.error||"AI_REQUEST_"+job.status.toUpperCase());
  }
  if(attempt===(options.maxPolls??36))break;
  try{
   await wait(Math.min(10_000,2500+attempt*500),options.signal);
   const next=await getCustomerAiRequest(id,await token(),options.signal);
   if(next.id!==id||next.requestId!==payload.request_id)throw new CustomerAiQueueHttpError(409,"AI_QUEUE_IDENTITY_INVALID");
   job=next;
  }catch(error){if(options.signal?.aborted){if(job.status==="queued"){try{await cancelCustomerAiRequest(id,await token());}catch{}}throw error;}if(!retryable(error))throw error;}
 }
 throw new Error("AI request is still processing. Open User Profile > AI request history to recover the result. Request reference: "+id);
}

export async function listCustomerAiRequests(accessToken:string,signal?:AbortSignal):Promise<CustomerAiQueueStatus[]>{
 const response=await fetch("/api/ai/requests",{headers:{authorization:"Bearer "+accessToken},cache:"no-store",signal});
 if(!response.ok)throw new CustomerAiQueueHttpError(response.status);
 const data=await response.json();
 if(!Array.isArray(data.requests))throw new Error("AI_QUEUE_HISTORY_INVALID");
 return data.requests;
}
