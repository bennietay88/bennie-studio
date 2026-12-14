/**
 * Coalesce overlapping reads of a single global, caller-independent value.
 * No completed value is retained: the next read always checks current state.
 * Use only for read-only platform-global data, never authenticated/tenant reads.
 */
export function createInFlightRead<T>(load:()=>Promise<T>):()=>Promise<T>{
 let active:Promise<T>|undefined;
 return ()=>{
  if(!active)active=Promise.resolve().then(load).finally(()=>{active=undefined;});
  return active;
 };
}
