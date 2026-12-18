import {activeWorkspaceIdentity} from './localWorkspaceLock.mjs';
export {inspectWorkspaceLock} from './localWorkspaceLock.mjs';
/** Confirm the exact live lock owner before opening the existing server.
 * The endpoint exposes only process identity, not data, credentials or jobs.
 */
export async function verifyRunningWorkspace(dir,port,request=fetch){
 const identity=activeWorkspaceIdentity(dir);
 if(!identity||!Number.isInteger(port)||port<1024||port>65535)return false;
 try{
  const response=await request(`http://127.0.0.1:${port}/api/local-workspace/instance`,{redirect:'error',signal:AbortSignal.timeout(2500)});
  if(!response.ok)return false;
  const actual=await response.json();
  const after=activeWorkspaceIdentity(dir);
  return actual.workspace==='bennie-revenue-os-v10'&&actual.pid===identity.pid&&actual.instance===identity.instance&&after?.pid===identity.pid&&after?.instance===identity.instance;
 }catch{return false;}
}
