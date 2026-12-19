import {homedir} from 'node:os';
import {join,resolve,dirname,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,readFileSync,lstatSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {spawnSync} from 'node:child_process';
import {inspectWorkspaceLock} from '../server/localStartupStatus.mjs';
import {isPublicSupabaseKey} from '../server/localPublicConfig.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');const dir=join(homedir(),'.config','bennie-studio');
console.log('Revenue OS V10 startup diagnosis — read-only, no credentials printed.');
console.log('Runtime: '+process.version+' ('+(process.versions.node.split('.')[0]==='26'?'PASS':'NEEDS 26.x')+')');
const npm=spawnSync(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm --version']:['--version'],{env:{...process.env,PATH:dirname(process.execPath)+delimiter+(process.env.PATH||'')},encoding:'utf8',timeout:10000});console.log('npm: '+(npm.status===0?'available':'missing or failed'));
let port=4317;try{
 const c=parseEnv(readFileSync(join(dir,'worker.env'),'utf8'));
 const ref='fxwjwnnqaczdhschqgef',url='https://'+ref+'.supabase.co';const p=Number(c.LOCAL_OUTREACH_PORT||4317);if(Number.isInteger(p)&&p>=1024&&p<=65535)port=p;
 const valid=c.NODE_ENV==='production'&&c.APP_CONFIG_PROFILE==='production'&&c.LOCAL_WORKER_PROJECT_REF===ref&&c.SUPABASE_URL===url&&c.VITE_SUPABASE_URL===url&&isPublicSupabaseKey(c.VITE_SUPABASE_ANON_KEY)&&!!c.SUPABASE_SERVICE_ROLE_KEY&&c.SUPABASE_SERVICE_ROLE_KEY!==c.VITE_SUPABASE_ANON_KEY&&Number.isInteger(p)&&p>=1024&&p<=65535;
 console.log('Private configuration: '+(valid?'required fields present (not live validated)':'incomplete or project mismatch'));
}catch(e){console.log('Private configuration: '+(e.code==='ENOENT'?'not found':'unreadable'));}
console.log('Dependencies: '+(['node_modules/tsx/package.json','node_modules/vite/bin/vite.js','node_modules/.bennie-outreach-install'].every(p=>existsSync(join(root,p)))?'present (not build tested)':'missing/incomplete'));
console.log('Built interface: '+(existsSync(join(root,'dist-local-outreach/local-outreach.html'))?'present':'missing'));
console.log('Process lock: '+inspectWorkspaceLock(dir).state);
try{
 const log=join(dir,'last-startup.log'),st=lstatSync(log);
 if(st.isFile()&&!st.isSymbolicLink()&&st.size<=100000){
  const tail=readFileSync(log,'utf8').split(/\r?\n/).slice(-14).filter(Boolean).map(line=>line.replace(/\u001b\[[0-9;]*m/g,''));
  if(tail.length)console.log('Last startup details (private values redacted):\n'+tail.join('\n'));
 }
}catch{/* No previous startup failure log. */}
try{const r=await fetch('http://127.0.0.1:'+port+'/admin/local_revenue_os',{redirect:'manual',signal:AbortSignal.timeout(4000)});const body=(await r.text()).slice(0,16000);console.log('Local browser endpoint: HTTP '+r.status+(r.ok&&body.includes('Bennie Outreach · Local Workspace')?' (workspace HTML detected)':' (workspace HTML not confirmed)'));}catch{console.log('Local browser endpoint: unreachable or timed out');}
console.log('If the endpoint is reachable, type http://127.0.0.1:'+port+' directly into your browser. Share these status lines and the last launcher error only. Never share worker.env or keys.');
