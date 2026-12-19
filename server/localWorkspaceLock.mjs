import {mkdirSync,openSync,writeFileSync,closeSync,readFileSync,unlinkSync,lstatSync,renameSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
export const lockFilename='revenue-os-local-process.lock';
const probeProcess=pid=>process.kill(pid,0);
const busy=()=>Error('LOCAL_WORKSPACE_ALREADY_RUNNING_OR_STALE_LOCK');
const fingerprint=nonce=>createHash('sha256').update(nonce).digest('hex');
// The private directory is trusted. Never treat a malformed, symlinked or
// permission-denied lock as dead, and never expose its raw nonce.
function snapshot(dir,probe=probeProcess){
 const file=join(dir,lockFilename);let st;
 try{st=lstatSync(file);}catch(e){return {state:e?.code==='ENOENT'?'absent':'unknown'};}
 try{
  if(!st.isFile()||st.isSymbolicLink()||st.size>4096)return {state:'unknown'};
  const raw=readFileSync(file,'utf8'),v=JSON.parse(raw);
  if(!Number.isSafeInteger(v.pid)||v.pid<1||typeof v.nonce!=='string'||!v.nonce.length)return {state:'unknown'};
  let state;try{probe(v.pid);state='active';}catch(e){state=e?.code==='ESRCH'?'stale':'unknown';}
  return {state,raw,pid:v.pid,instance:fingerprint(v.nonce),dev:st.dev,ino:st.ino};
 }catch{return {state:'unknown'};}
}
export function inspectWorkspaceLock(dir,probe=probeProcess){return {state:snapshot(dir,probe).state};}
export function activeWorkspaceIdentity(dir,probe=probeProcess){
 const current=snapshot(dir,probe);return current.state==='active'?{pid:current.pid,instance:current.instance}:null;
}
/** Serialize recovery across processes. Preserve the exact dead lock under a
 * private backup name; recheck identity and liveness after obtaining the guard.
 * A crash in the tiny recovery critical section leaves a guard for inspection,
 * not permission to break a possibly live lock. Ordinary lock acquisition is
 * still an atomic exclusive create; a concurrent winner cannot be overwritten.
 */
export function recoverStaleWorkspaceLock(dir,{expectedInstance,probe=probeProcess}={}){
 const current=snapshot(dir,probe);
 if(current.state==='absent')return false;
 if(current.state!=='stale'||(expectedInstance&&expectedInstance!==current.instance))throw busy();
 const file=join(dir,lockFilename),guard=file+'.recovery';
 try{mkdirSync(guard,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw Error('LOCAL_WORKSPACE_RECOVERY_BUSY');throw e;}
 try{
  const checked=snapshot(dir,probe);
  if(checked.state==='absent')return false;
  if(checked.state!=='stale'||checked.raw!==current.raw||checked.dev!==current.dev||checked.ino!==current.ino)throw busy();
  renameSync(file,file+'.stale-'+randomUUID());
  return true;
 }finally{rmdirSync(guard);}
}
export function acquireWorkspaceLock(dir,pid=process.pid,{recoverStale=false}={}){
 mkdirSync(dir,{recursive:true,mode:0o700});const file=join(dir,lockFilename),nonce=randomUUID();let fd,recovered=false;
 try{fd=openSync(file,'wx',0o600);}catch(e){
  if(e.code!=='EEXIST')throw e;
  if(!recoverStale)throw busy();
  recovered=recoverStaleWorkspaceLock(dir);
  try{fd=openSync(file,'wx',0o600);}catch(second){if(second.code==='EEXIST')throw busy();throw second;}
 }
 try{writeFileSync(fd,JSON.stringify({pid,nonce,startedAt:new Date().toISOString()}));}catch(e){try{closeSync(fd);}finally{try{unlinkSync(file);}catch{}}throw e;}closeSync(fd);
 let released=false;return {recovered,identity:{pid,instance:fingerprint(nonce)},release(){if(released)return;released=true;try{const current=JSON.parse(readFileSync(file,'utf8'));if(current.pid===pid&&current.nonce===nonce)unlinkSync(file);}catch{/* preserve a different or unreadable lock */}}};
}
