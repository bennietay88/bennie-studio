/**
 * Coalesce realtime invalidations into a bounded refresh, with at most one
 * request in flight. Hidden tabs retain a dirty bit instead of fetching.
 * Manual refresh stays immediate; errors do not permanently disable retries.
 */
export function createCoalescedRefresh(
 run:()=>Promise<void>,
 isVisible:()=>boolean,
 schedule:(cb:()=>void)=>()=>void=(cb)=>{const timer=setTimeout(cb,750);return ()=>clearTimeout(timer);},
){
 let dirty=false,disposed=false;
 let cancelTimer:(()=>void)|null=null;
 let inFlight:Promise<void>|null=null;
 function arm(){
  if(disposed||!dirty||inFlight||cancelTimer||!isVisible())return;
  cancelTimer=schedule(()=>{
   cancelTimer=null;
   if(!disposed&&dirty&&isVisible())void refresh().catch(()=>{});
  });
 }
 function refresh():Promise<void>{
  if(disposed)return Promise.resolve();
  if(cancelTimer){cancelTimer();cancelTimer=null;}
  if(inFlight){dirty=true;return inFlight;}
  dirty=false;
  inFlight=Promise.resolve().then(run).finally(()=>{
   inFlight=null;
   arm();
  });
  return inFlight;
 }
 function notify(){if(!disposed){dirty=true;arm();}}
 function dispose(){disposed=true;dirty=false;cancelTimer?.();cancelTimer=null;}
 return {refresh,notify,visibilityChanged:arm,dispose};
}
