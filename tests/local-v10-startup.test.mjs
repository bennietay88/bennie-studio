import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,chmodSync,symlinkSync,readdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {inspectWorkspaceLock,verifyRunningWorkspace} from '../server/localStartupStatus.mjs';
import {lockFilename,acquireWorkspaceLock,recoverStaleWorkspaceLock,activeWorkspaceIdentity} from '../server/localWorkspaceLock.mjs';
test('startup lock inspection distinguishes live, stale and unverifiable locks without writing',()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-start-'));try{
  const file=join(dir,lockFilename);assert.deepEqual(inspectWorkspaceLock(dir),{state:'absent'});
  const raw=JSON.stringify({pid:42,nonce:'fixture'});writeFileSync(file,raw);
  assert.deepEqual(inspectWorkspaceLock(dir,pid=>assert.equal(pid,42)),{state:'active'});
  assert.deepEqual(inspectWorkspaceLock(dir,()=>{throw Object.assign(Error(),{code:'ESRCH'});}),{state:'stale'});
  assert.deepEqual(inspectWorkspaceLock(dir,()=>{throw Object.assign(Error(),{code:'EPERM'});}),{state:'unknown'});
  assert.equal(readFileSync(file,'utf8'),raw);writeFileSync(file,'bad json');assert.deepEqual(inspectWorkspaceLock(dir),{state:'unknown'});
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('launch runtime selection can find a compatible versioned nvm install behind a wrong PATH node', {skip:process.platform==='win32'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-node-'));try{
  const wrong=join(dir,'bin'),right=join(dir,'.nvm','versions','node','v26.0.0','bin');mkdirSync(wrong);mkdirSync(right,{recursive:true});
  writeFileSync(join(wrong,'node'),'#!/bin/sh\nexit 1\n',{mode:0o700});writeFileSync(join(right,'node'),'#!/bin/sh\nexit 0\n',{mode:0o700});
  const script=resolve('scripts/select-local-node.sh');const r=spawnSync('/bin/sh',['-c','. "$1"; select_local_node && printf "%s\n" "$NODE"','test',script],{cwd:dir,env:{HOME:dir,NVM_DIR:join(dir,'.nvm'),PATH:wrong+':/usr/bin:/bin'},encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stdout.trim(),join(right,'node'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('startup diagnostics never echo private configuration and do not write it',()=>{
 const home=mkdtempSync(join(tmpdir(),'revenue-diagnostic-'));try{
  const dir=join(home,'.config','bennie-studio');mkdirSync(dir,{recursive:true});const raw='SUPABASE_SERVICE_ROLE_KEY=PRIVATE_FIXTURE_DO_NOT_PRINT\nVITE_SUPABASE_ANON_KEY=PUBLIC_FIXTURE_DO_NOT_PRINT\nLOCAL_OUTREACH_PORT=65299\n';const file=join(dir,'worker.env');writeFileSync(file,raw);
  const r=spawnSync(process.execPath,['scripts/diagnose-local-outreach.mjs'],{env:{...process.env,HOME:home,USERPROFILE:home},encoding:'utf8',timeout:20000});assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Private configuration: incomplete/);assert.match(r.stdout,/Local browser endpoint:/);assert.doesNotMatch(r.stdout+r.stderr,/FIXTURE_DO_NOT_PRINT/);assert.equal(readFileSync(file,'utf8'),raw);
 }finally{rmSync(home,{recursive:true,force:true});}
});

// Exercise the real filesystem and operating-system process checks without any
// live workspace, credentials, network provider or production data.
const lockModule=new URL('../server/localWorkspaceLock.mjs',import.meta.url).href;
const staleFixture=dir=>{
 const r=spawnSync(process.execPath,['--input-type=module','-e',`import {acquireWorkspaceLock} from ${JSON.stringify(lockModule)}; acquireWorkspaceLock(${JSON.stringify(dir)});`],{encoding:'utf8',timeout:5000});
 assert.equal(r.status,0,r.stderr);assert.equal(inspectWorkspaceLock(dir).state,'stale');
 return readFileSync(join(dir,lockFilename),'utf8');
};
test('one-click server acquisition automatically archives an actual dead-process lock and starts a fresh owner',()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-stale-auto-'));try{
  const raw=staleFixture(dir),guard=acquireWorkspaceLock(dir,process.pid,{recoverStale:true});
  assert.equal(guard.recovered,true);assert.equal(inspectWorkspaceLock(dir).state,'active');
  const copies=readdirSync(dir).filter(f=>f.startsWith(lockFilename+'.stale-'));assert.equal(copies.length,1);assert.equal(readFileSync(join(dir,copies[0]),'utf8'),raw);
  assert.deepEqual(activeWorkspaceIdentity(dir),guard.identity);guard.release();assert.equal(inspectWorkspaceLock(dir).state,'absent');
  const next=acquireWorkspaceLock(dir,process.pid,{recoverStale:true});assert.equal(next.recovered,false);next.release();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('automatic recovery refuses an active, malformed, or inaccessible lock and never alters it',()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-safe-lock-'));try{
  const a=acquireWorkspaceLock(dir),file=join(dir,lockFilename),raw=readFileSync(file,'utf8');
  assert.throws(()=>acquireWorkspaceLock(dir,process.pid,{recoverStale:true}),/ALREADY_RUNNING/);assert.equal(readFileSync(file,'utf8'),raw);
  assert.throws(()=>recoverStaleWorkspaceLock(dir,{probe:()=>{throw Object.assign(Error(),{code:'EPERM'});}}),/ALREADY_RUNNING/);assert.equal(readFileSync(file,'utf8'),raw);a.release();
  writeFileSync(file,'not valid JSON');assert.throws(()=>acquireWorkspaceLock(dir,process.pid,{recoverStale:true}),/ALREADY_RUNNING/);assert.equal(readFileSync(file,'utf8'),'not valid JSON');assert.deepEqual(readdirSync(dir),[lockFilename]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('automatic recovery refuses symbolic links (including dangling links)',{skip:process.platform==='win32'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-lock-link-'));try{
  const file=join(dir,lockFilename),target=join(dir,'other');writeFileSync(target,'preserve');symlinkSync(target,file);
  assert.equal(inspectWorkspaceLock(dir).state,'unknown');assert.throws(()=>acquireWorkspaceLock(dir,process.pid,{recoverStale:true}),/ALREADY_RUNNING/);assert.equal(readFileSync(target,'utf8'),'preserve');rmSync(target);
  assert.equal(inspectWorkspaceLock(dir).state,'unknown');assert.throws(()=>acquireWorkspaceLock(dir,process.pid,{recoverStale:true}),/ALREADY_RUNNING/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('a lock that changed during recovery is preserved, and an occupied recovery guard blocks recovery',()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-race-'));try{
  const raw=staleFixture(dir),file=join(dir,lockFilename);mkdirSync(file+'.recovery');
  assert.throws(()=>recoverStaleWorkspaceLock(dir),/RECOVERY_BUSY/);assert.equal(readFileSync(file,'utf8'),raw);rmSync(file+'.recovery',{recursive:true});
  const replacement=JSON.stringify({pid:process.pid,nonce:'replacement'});let probes=0;
  assert.throws(()=>recoverStaleWorkspaceLock(dir,{probe:()=>{if(++probes===1){writeFileSync(file,replacement);throw Object.assign(Error(),{code:'ESRCH'});}}}),/ALREADY_RUNNING/);
  assert.equal(readFileSync(file,'utf8'),replacement);assert.equal(existsSync(file+'.recovery'),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('concurrent one-click launches admit only one workspace owner and preserve exactly one stale lock',{timeout:12000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-race-launch-')),children=[];
 try{
  const raw=staleFixture(dir),script=`import {acquireWorkspaceLock} from ${JSON.stringify(lockModule)}; try{const a=acquireWorkspaceLock(${JSON.stringify(dir)},process.pid,{recoverStale:true});process.once('exit',()=>a.release());console.log('OWNER');process.stdin.resume();process.stdin.once('end',()=>process.exit(0));}catch(e){console.log('BLOCKED '+e.message);}`;
  const attempts=Array.from({length:6},()=>{
   const child=spawn(process.execPath,['--input-type=module','-e',script],{stdio:['pipe','pipe','pipe']});children.push(child);
   const finished=once(child,'close');let output='';const verdict=new Promise((resolve,reject)=>{child.stdout.on('data',c=>{output+=c;const line=output.split('\n')[0];if(output.includes('\n'))resolve(line);});child.once('error',reject);child.once('close',()=>{if(!output.includes('\n'))reject(Error('No child verdict'));});});return {child,finished,verdict};
  });
  const results=await Promise.all(attempts.map(x=>x.verdict));assert.equal(results.filter(x=>x==='OWNER').length,1,results.join('\n'));assert.equal(results.filter(x=>x.startsWith('BLOCKED ')).length,5);
  assert.equal(inspectWorkspaceLock(dir).state,'active');const copies=readdirSync(dir).filter(n=>n.startsWith(lockFilename+'.stale-'));assert.equal(copies.length,1);assert.equal(readFileSync(join(dir,copies[0]),'utf8'),raw);
  attempts.forEach(x=>x.child.stdin.end());await Promise.all(attempts.map(x=>x.finished));assert.equal(inspectWorkspaceLock(dir).state,'absent');
 }finally{children.forEach(c=>{if(c.exitCode===null)c.kill();});rmSync(dir,{recursive:true,force:true});}
});
test('second launch reuses only the exact verified loopback workspace identity',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'revenue-instance-'));const guard=acquireWorkspaceLock(dir);let identity={workspace:'bennie-revenue-os-v10',...guard.identity};
 const server=createServer((req,res)=>{assert.equal(req.url,'/api/local-workspace/instance');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(identity));});
 try{server.listen(0,'127.0.0.1');await once(server,'listening');const port=server.address().port;
  assert.equal(await verifyRunningWorkspace(dir,port),true);identity={...identity,pid:process.pid+1};assert.equal(await verifyRunningWorkspace(dir,port),false);identity={...identity,pid:process.pid,instance:'wrong'};assert.equal(await verifyRunningWorkspace(dir,port),false);
  identity={workspace:'bennie-revenue-os-v10',...guard.identity};guard.release();assert.equal(await verifyRunningWorkspace(dir,port),false);
 }finally{guard.release();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});}
});
test('launcher, worker and API wiring support one-click recovery and orderly hangup shutdown',async()=>{
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');const launcher=read('scripts/portable-outreach.mjs'),start=read('scripts/start-local-outreach.mjs'),server=read('scripts/local-outreach-server.ts');
 assert.match(launcher,/verifyRunningWorkspace\(dir,port\)/);assert.doesNotMatch(launcher,/select 5 and confirm RECOVER LOCK/);
 assert.match(server,/recoverStale:true/);assert.match(server,/process\.once\('exit',\(\)=>processLock\.release\(\)\)/);assert.match(server,/app\.get\("\/api\/local-workspace\/instance"/);
 for(const code of [launcher,start,server])assert.match(code,/SIGHUP/);
 assert.match(start,/child\.once\("exit"/);assert.match(launcher,/start-local-outreach/);assert.match(server,/listener\.close\(\)/);
 const {localWorkspaceApiAllowed}=await import('../server/localWorkspaceBoundary.ts');assert.equal(localWorkspaceApiAllowed('GET','/api/local-workspace/instance'),true);assert.equal(localWorkspaceApiAllowed('POST','/api/local-workspace/instance'),false);assert.equal(localWorkspaceApiAllowed('GET','/api/local-workspace/instance/extra'),false);
});


test('macOS login startup consolidates old and new LaunchAgent identifiers',()=>{
 const source=readFileSync('scripts/macos-login-startup.mjs','utf8');
 assert.match(source,/const label="com\.bennie\.studio\.localops"/);
 assert.match(source,/const legacyLabel="com\.benniestudio\.localoutreach"/);
 assert.match(source,/removeAgent\(legacyLabel\)/);
 assert.ok(source.indexOf('if(action==="remove")')<source.indexOf('process.versions.node'));
 assert.match(source,/removeAgent\(legacyLabel\);\s*removeAgent\(label\);\s*writeFileSync\(plist/);
 assert.match(source,/node_modules",".bennie-outreach-install/);
});
test('legacy login commands delegate to the canonical installer',()=>{
 const adapter=readFileSync('scripts/local-outreach-login.mjs','utf8');
 assert.match(adapter,/action==="enable"\?"install":action==="disable"\?"remove"/);
 assert.match(adapter,/macos-login-startup\.mjs/);
 for(const path of ['Enable Bennie Outreach Login.command','Remove Bennie Outreach Login.command']){
  const command=readFileSync(path,'utf8');
  assert.match(command,/scripts\/macos-login-startup\.mjs/);
  assert.doesNotMatch(command,/scripts\/local-outreach-login\.mjs/);
 }
});
test('primary login startup removal does not force a Node 26 installation',()=>{
 const command=readFileSync('Configure Login Startup.command','utf8');
 assert.match(command,/scripts\/select-local-node\.sh/);
 const removeBranch=command.slice(command.indexOf('REMOVE)'));
 assert.doesNotMatch(removeBranch,/select_local_node/);
 assert.match(removeBranch,/command -v node/);
});
