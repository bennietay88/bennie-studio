/**
 * Public document-scoped content snapshot. Local defaults render immediately.
 * Requests are deduplicated and bounded; timed-out responses never replace
 * the snapshot. Distinguish unavailable content from an authoritative miss.
 */
export type PublicContentStatus = "pending" | "ready" | "unavailable";
export function createPublicContentResource<T>(fallback:T,load:(signal:AbortSignal)=>Promise<T>,timeoutMs=2500){
 let snapshot:T=fallback;
 let request:Promise<T>|null=null;
 let status:PublicContentStatus="pending";
 let pending=false;
 const listeners=new Set<()=>void>();
 const publish=(result:{value:T;status:PublicContentStatus})=>{
  snapshot=result.value;status=result.status;listeners.forEach(listener=>listener());return snapshot;
 };
 function ensure(force=false):Promise<T>{
  if(request&&(!force||pending))return request;
  pending=true;
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>;
  type Result={value:T;status:PublicContentStatus};
  const timeout=new Promise<Result>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve({value:snapshot,status:"unavailable"});},timeoutMs);});
  const fetchResult:Promise<Result>=Promise.resolve().then(()=>load(controller.signal))
    .then(value=>({value,status:"ready" as const}))
    .catch(()=>({value:snapshot,status:"unavailable" as const}));
  request=Promise.race([fetchResult,timeout]).then(publish).finally(()=>{clearTimeout(timer);pending=false;});
  return request;
 }
 return {ensure,getSnapshot:()=>snapshot,getStatus:()=>status,isSettled:()=>status!=="pending",subscribe:(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};}};
}
