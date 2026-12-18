import {execFileSync} from 'node:child_process';
import {freemem,totalmem} from 'node:os';

// Memory telemetry adjusts concurrency, never blocks the internal audit queue.
// Audits retain bounded public HTTP retrieval, response-size limits and lease fencing.
export function memoryAdmission({platform,freeRatio,pressure,concurrency}) {
 const limit=concurrency===2?2:1;
 const low=!Number.isFinite(freeRatio)||freeRatio<0.12;
 const mac=platform==='darwin';
 const status=mac&&[1,2,4].includes(pressure)?({1:'normal',2:'warning',4:'critical'}[pressure]):'unknown';
 const reduced=low||status==='warning'||status==='critical'||(mac&&status==='unknown');
 const slots=reduced?1:limit;
 const reason=status==='critical'?'Critical macOS memory pressure: internal audits continue one at a time. Pause manually if the Mac becomes unresponsive.'
  :status==='warning'?'Elevated macOS memory pressure: continuing one internal audit at a time.'
  :mac&&status==='unknown'?'macOS pressure reading unavailable: continuing one internal audit at a time.'
  :low?'Low unused RAM: continuing one internal audit at a time.'
  :'Internal audits enabled at the configured concurrency.';
 // Optional customer precomputation may be skipped; its hosted fallback remains available.
 return {slots,pressure:status,reason,optionalPrecomputeAllowed:!reduced};
}
let cachedAt=0,cachedPressure=null;
export function getWorkerMemoryAdmission(concurrency) {
 if(process.platform==='darwin' && Date.now()-cachedAt>=5000){
  cachedAt=Date.now();cachedPressure=null;
  try{const n=Number(execFileSync('/usr/sbin/sysctl',['-n','kern.memorystatus_vm_pressure_level'],{encoding:'utf8',timeout:1000,stdio:['ignore','pipe','ignore']}).trim());if([1,2,4].includes(n))cachedPressure=n;}catch{/* Advisory only. */}
 }
 return memoryAdmission({platform:process.platform,freeRatio:freemem()/totalmem(),pressure:cachedPressure,concurrency});
}
