import {spawnSync,spawn} from "node:child_process";
import {resolve} from "node:path";
import {existsSync} from "node:fs";
import {isPublicSupabaseKey} from "../server/localPublicConfig.mjs";
const env=process.env;
const url=env.VITE_SUPABASE_URL||"",anon=env.VITE_SUPABASE_ANON_KEY||"",ref=env.LOCAL_WORKER_PROJECT_REF||"";
if(env.VERCEL||env.VERCEL_ENV||env.CI||env.NODE_ENV!=="production"||env.APP_CONFIG_PROFILE!=="production"||!/^[a-z0-9]{20}$/.test(ref)||url!=="https://"+ref+".supabase.co"||!env.SUPABASE_SERVICE_ROLE_KEY||anon===env.SUPABASE_SERVICE_ROLE_KEY||!isPublicSupabaseKey(anon)){
 console.error("Local production configuration required. Check the private worker.env file; browser key must be public.");process.exit(1);
}
const vite=resolve("node_modules/vite/bin/vite.js");
if(!existsSync(vite)){console.error("Install locked dependencies with npm ci first.");process.exit(1);}
// The frontend build process receives only public Supabase configuration and
// basic OS/runtime variables. Never forward server/provider credentials.
const browserEnv=Object.fromEntries(["PATH","HOME","USER","TMPDIR","TEMP","TMP","SYSTEMROOT","SystemRoot","NODE_ENV"].filter(k=>env[k]!==undefined).map(k=>[k,env[k]]));
Object.assign(browserEnv,{VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:anon,LOCAL_WORKER_PROJECT_REF:ref});
const build=spawnSync(process.execPath,[vite,"build","--config","vite.local-outreach.config.ts"],{env:browserEnv,stdio:"inherit"});
if(build.status!==0){console.error("Local frontend build failed.");process.exit(1);}
console.log("[3/3] Interface built. Starting the loopback server...");
const child=spawn(process.execPath,["--import","tsx","scripts/local-outreach-server.ts"],{env,stdio:"inherit"});
let stopping=false;
child.once("error",()=>{process.exitCode=1;});
child.once("exit",(code,signal)=>{process.exitCode=code??(signal?1:0);});
for(const signal of ["SIGINT","SIGTERM",...(process.platform==="win32"?[]:["SIGHUP"])])process.on(signal,()=>{
 if(stopping)return;stopping=true;
 if(child.exitCode!==null||child.signalCode!==null)return;
 try{child.kill(signal);}catch{process.exitCode=1;}
});
