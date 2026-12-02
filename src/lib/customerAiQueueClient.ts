// Optional paid-queue client. Callers must retain the original request_id when retrying
// an ambiguous enqueue. Never fall back to synchronous generation after enqueue.
export type CustomerAiQueueStatus = {id:string;requestId:string;status:"queued"|"processing"|"completed"|"failed"|"cancelled"|"refund_pending"|"expired";result:Record<string,unknown>|null;error:string|null};
export async function enqueueCustomerAi(input:Record<string,unknown>,accessToken:string,signal?:AbortSignal):Promise<CustomerAiQueueStatus>{
 const response=await fetch("/api/ai/generate-async",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+accessToken},body:JSON.stringify(input),signal,cache:"no-store"});
 if(!response.ok)throw new Error("AI_QUEUE_HTTP_"+response.status);
 return response.json();
}
export async function getCustomerAiRequest(id:string,accessToken:string,signal?:AbortSignal):Promise<CustomerAiQueueStatus>{
 const response=await fetch("/api/ai/requests/"+encodeURIComponent(id),{headers:{authorization:"Bearer "+accessToken},signal,cache:"no-store"});
 if(!response.ok)throw new Error("AI_QUEUE_HTTP_"+response.status);
 return response.json();
}
export async function cancelCustomerAiRequest(id:string,accessToken:string):Promise<CustomerAiQueueStatus>{
 const response=await fetch("/api/ai/requests/"+encodeURIComponent(id)+"/cancel",{method:"POST",headers:{authorization:"Bearer "+accessToken},cache:"no-store"});
 if(!response.ok)throw new Error("AI_QUEUE_HTTP_"+response.status);
 return response.json();
}
