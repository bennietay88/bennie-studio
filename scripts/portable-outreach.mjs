import {createHash} from "node:crypto";
import {spawn,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync,lstatSync,chmodSync} from "node:fs";
import {homedir} from "node:os";
import {resolve,dirname,join,delimiter} from "node:path";
import {fileURLToPath} from "node:url";
import {parseEnv} from "node:util";
import {inspectWorkspaceLock,verifyRunningWorkspace} from "../server/localStartupStatus.mjs";
import {isPublicSupabaseKey} from "../server/localPublicConfig.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const background=process.argv.includes("--background");
process.chdir(root);
const version=process.versions.node.split(".")[0];
const platform=process.platform;
const projectRef="fxwjwnnqaczdhschqgef";
const projectUrl="https://"+projectRef+".supabase.co";
const dir=join(homedir(),".config","bennie-studio");
const configPath=join(dir,"worker.env");
const startupLog=join(dir,"last-startup.log");
const allowed=new Set(["NODE_ENV","APP_CONFIG_PROFILE","SUPABASE_URL","VITE_SUPABASE_URL","VITE_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","LOCAL_WORKER_PROJECT_REF","LOCAL_OUTREACH_PORT","RESEND_API_KEY","RESEND_FROM_EMAIL","SALES_REPLY_TO","APP_PUBLIC_URL","LOCAL_REVENUE_GOOGLE_OWNER_ID","LOCAL_REVENUE_GOOGLE_ACCESS_TOKEN","LOCAL_REVENUE_GOOGLE_REFRESH_TOKEN","LOCAL_REVENUE_GOOGLE_CLIENT_ID","LOCAL_REVENUE_GOOGLE_CLIENT_SECRET","LOCAL_REVENUE_FREELANCER_OWNER_ID","LOCAL_REVENUE_FREELANCER_TOKEN","LOCAL_REVENUE_LINKEDIN_OWNER_ID","LOCAL_REVENUE_LINKEDIN_AUTHOR","LOCAL_REVENUE_LINKEDIN_VERSION","LOCAL_REVENUE_LINKEDIN_TOKEN"]);
const template=[
 "# Bennie Studio & Resources Local Workspace private configuration. Do not share or commit.",
 "# Use the existing Supabase project and public anon/publishable key.",
 "NODE_ENV=production","APP_CONFIG_PROFILE=production",
 "LOCAL_WORKER_PROJECT_REF="+projectRef,"SUPABASE_URL="+projectUrl,"VITE_SUPABASE_URL="+projectUrl,
 "VITE_SUPABASE_ANON_KEY=","SUPABASE_SERVICE_ROLE_KEY=",
 "# Only if your existing managed sales provider is not configured:",
 "RESEND_API_KEY=","RESEND_FROM_EMAIL=","SALES_REPLY_TO=",
 "LOCAL_OUTREACH_PORT=4317",
 "# Optional Revenue OS read-only integrations (keep private; do not paste into chat):",
 "LOCAL_REVENUE_GOOGLE_OWNER_ID=","LOCAL_REVENUE_GOOGLE_ACCESS_TOKEN=","LOCAL_REVENUE_GOOGLE_CLIENT_ID=","LOCAL_REVENUE_GOOGLE_CLIENT_SECRET=","LOCAL_REVENUE_GOOGLE_REFRESH_TOKEN=",
 "LOCAL_REVENUE_FREELANCER_OWNER_ID=","LOCAL_REVENUE_FREELANCER_TOKEN=","LOCAL_REVENUE_LINKEDIN_OWNER_ID=","LOCAL_REVENUE_LINKEDIN_AUTHOR=","LOCAL_REVENUE_LINKEDIN_VERSION=","LOCAL_REVENUE_LINKEDIN_TOKEN=",""
].join("\n");

function openFile(file){
 const options={stdio:"ignore",detached:true};
 const result=platform==="darwin"?spawn("open",["-e",file],options):platform==="win32"?spawn("notepad.exe",[file],options):spawn("xdg-open",[file],options);
 result.on("error",()=>console.log("Open this configuration file in your local text editor: "+file));
 result.unref();
}
function openBrowser(url){
 const options={stdio:"ignore",detached:true};
 const result=platform==="darwin"?spawn("open",[url],options):platform==="win32"?spawn("rundll32.exe",["url.dll,FileProtocolHandler",url],options):spawn("xdg-open",[url],options);
 result.on("error",()=>console.log("Open in your browser: "+url));
 result.unref();
}
function safeEnvironment(){
 const names=["PATH","HOME","USER","USERPROFILE","TMPDIR","TEMP","TMP","SYSTEMROOT","SystemRoot","ComSpec","PATHEXT","WINDIR","windir","APPDATA","LOCALAPPDATA","HOMEDRIVE","HOMEPATH","LANG","LC_ALL","SHELL"];
 return {...Object.fromEntries(names.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]])),PATH:dirname(process.execPath)+delimiter+(process.env.PATH||"")};
}

const requiredPackages=["tsx","vite","express","@supabase/supabase-js","react","react-dom","zod","lucide-react","@vitejs/plugin-react","@tailwindcss/vite"];
function inspectDependencies(env){
 const npm=spawnSync(process.platform==="win32"?"cmd.exe":"npm",process.platform==="win32"?["/d","/s","/c","npm --version"]:["--version"],{cwd:root,env,encoding:"utf8",timeout:15000,maxBuffer:1024*1024});
 if(npm.error||npm.status!==0)throw Error("npm is unavailable. Reinstall Node.js 26 (including npm) and relaunch.");
 const npmVersion=String(npm.stdout||"").trim();
 const npmMajor=Number(npmVersion.split(".")[0]);
 if(!Number.isInteger(npmMajor)||npmMajor<10)throw Error("npm 10 or newer is required. Update Node.js 26 and relaunch.");
 const packages=spawnSync(process.platform==="win32"?"cmd.exe":"npm",process.platform==="win32"?["/d","/s","/c","npm ls --depth=0 --json"]:["ls","--depth=0","--json"],{cwd:root,env,encoding:"utf8",timeout:90000,maxBuffer:4*1024*1024});
 let report=null;try{report=JSON.parse(packages.stdout||"{}");}catch{}
 const listed=report?.dependencies&&typeof report.dependencies==="object"?report.dependencies:{};
 const missing=requiredPackages.filter(name=>!existsSync(join(root,"node_modules",name,"package.json"))||!listed[name]);
 const problems=Array.isArray(report?.problems)?report.problems:[];
 return {npmVersion,ok:packages.status===0&&missing.length===0&&problems.length===0,missing,problems:problems.slice(0,20),status:packages.status};
}
async function main(){
 if(version!=="26")throw Error("Node.js 26 is required by this release. Install it once, then reopen the launcher.");
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("This launcher is for a trusted local computer only.");
 mkdirSync(dir,{recursive:true,mode:0o700});
 if(!existsSync(configPath)){
  writeFileSync(configPath,template,{flag:"wx",mode:0o600});
  console.log("First-time setup: enter the existing public Supabase key and private server key in this private file. Save it, close it and double-click Start Bennie Studio.command again. No email is sent or automation enabled.");
  if(!background)openFile(configPath);process.exitCode=2;return;
 }
 if(platform!=="win32"&&(statSync(configPath).mode&0o077))chmodSync(configPath,0o600);
 const config=parseEnv(readFileSync(configPath,"utf8"));
 for(const name of Object.keys(config))if(!allowed.has(name))throw Error("Unexpected setting in worker.env: "+name);
 const port=Number(config.LOCAL_OUTREACH_PORT||4317);
 if(config.NODE_ENV!=="production"||config.APP_CONFIG_PROFILE!=="production"||config.LOCAL_WORKER_PROJECT_REF!==projectRef||config.SUPABASE_URL!==projectUrl||config.VITE_SUPABASE_URL!==projectUrl||!isPublicSupabaseKey(config.VITE_SUPABASE_ANON_KEY)||!config.SUPABASE_SERVICE_ROLE_KEY||config.SUPABASE_SERVICE_ROLE_KEY===config.VITE_SUPABASE_ANON_KEY||!Number.isInteger(port)||port<1024||port>65535){
  console.log("Configuration incomplete or project mismatch. Correct the local file, save it and relaunch. Do not paste keys into chat or email.");
  if(!background)openFile(configPath);process.exitCode=2;return;
 }
 const lock=inspectWorkspaceLock(dir);
 if(lock.state==="active"){
  if(await verifyRunningWorkspace(dir,port)){
   console.log("Bennie Studio & Resources Local Workspace: http://127.0.0.1:"+port);
   console.log("Reusing the running workspace. No additional server or worker started.");
   if(!background)openBrowser("http://127.0.0.1:"+port);return;
  }
  throw Error("A Bennie workspace from this or an earlier release is still active. Double-click Stop Bennie Outreach.command in this folder, then relaunch. It verifies the server before stopping it. Do not remove a live lock.");
 }
 if(lock.state==="unknown")throw Error("Workspace process lock cannot be verified. Preserve it and inspect via maintenance; do not remove it while another server may be running.");
 if(lock.state==="stale")console.log("Previous session ended without releasing its lock. The server will automatically preserve and recover the dead-process lock when it starts.");
 console.log("[1/3] Runtime and private configuration validated (Node "+process.version+").");
 const dependencyEnv={...safeEnvironment(),NODE_ENV:"development"};
 const fingerprint=createHash("sha256").update(readFileSync("package-lock.json")).update(platform+":"+process.arch+":"+version).digest("hex");
 const marker=join(root,"node_modules",".bennie-studio-local-install");
 let dependencyState=inspectDependencies(dependencyEnv);
 const markerMatches=existsSync(marker)&&readFileSync(marker,"utf8")===fingerprint;
 if(!markerMatches||!dependencyState.ok){
  console.log("[2/4] Installing locked dependencies for this computer. Internet access is required on first launch or after a lockfile/platform update.");
  const cmd=platform==="win32"?"cmd.exe":"npm";
  const args=platform==="win32"?["/d","/s","/c","npm ci --include=dev"]:["ci","--include=dev"];
  const installed=spawnSync(cmd,args,{cwd:root,env:dependencyEnv,stdio:"inherit",timeout:15*60*1000});
  if(installed.error||installed.status!==0)throw Error("Dependency installation failed. Check Node.js 26, npm and internet connectivity, then relaunch.");
  dependencyState=inspectDependencies(dependencyEnv);
  if(!dependencyState.ok)throw Error("Dependency verification failed after npm ci. Missing: "+dependencyState.missing.join(", ")+"; npm problems: "+dependencyState.problems.join("; "));
  writeFileSync(marker,fingerprint,{mode:0o600});
 }
 console.log("[1/4] Runtime, Node.js "+process.version+", npm "+dependencyState.npmVersion+" and locked dependencies validated.");
 console.log("[2/4] Dependency tree verified. Building local interface...");
 const env={...safeEnvironment(),...config};
 const child=spawn(process.execPath,["scripts/start-local-outreach.mjs"],{cwd:root,env,stdio:["inherit","pipe","pipe"]});
 let opened=false,finished=false,buffered={stdout:"",stderr:""},recent=[],recentBytes=0;
 const privateValues=Object.entries(config).filter(([name,value])=>/KEY|TOKEN|SECRET|PASSWORD/i.test(name)&&typeof value==="string"&&value.length>=6).map(([,value])=>value).sort((a,b)=>b.length-a.length);
 const redact=value=>privateValues.reduce((result,secret)=>result.replaceAll(secret,"[redacted]"),value);
 const remember=(stream,line)=>{
  const safe=redact(line);recent.push("["+stream+"] "+safe);recentBytes+=safe.length;
  while(recentBytes>80000&&recent.length>1)recentBytes-=recent.shift().length;
  if(stream==="stdout"&&!opened&&safe.includes("Bennie Studio & Resources Local Workspace: http://127.0.0.1:"+port)){opened=true;if(!background)openBrowser("http://127.0.0.1:"+port);}
  (stream==="stdout"?process.stdout:process.stderr).write(safe);
 };
 const consume=(stream,chunk,flush=false)=>{
  buffered[stream]+=chunk?.toString()||"";
  let newline;
  while((newline=buffered[stream].indexOf("\n"))>=0){const line=buffered[stream].slice(0,newline+1);buffered[stream]=buffered[stream].slice(newline+1);remember(stream,line);}
  if(buffered[stream].length>65536){remember(stream,buffered[stream].slice(0,65536));buffered[stream]=buffered[stream].slice(65536);}
  if(flush&&buffered[stream]){remember(stream,buffered[stream]);buffered[stream]="";}
 };
 child.stdout.on("data",chunk=>consume("stdout",chunk));
 child.stderr.on("data",chunk=>consume("stderr",chunk));
 const finishFailure=(code,signal,message)=>{
  if(finished)return;finished=true;
  consume("stdout",null,true);consume("stderr",null,true);
  if(message)remember("launcher",message+"\n");
  const detail="\nStartup time: "+new Date().toISOString()+"\nRuntime: "+process.version+"\nExit: "+(signal?"signal "+signal:"code "+code)+"\n";
  try{if(existsSync(startupLog)){const st=lstatSync(startupLog);if(!st.isFile()||st.isSymbolicLink())throw Error("Unsafe startup log path.");}writeFileSync(startupLog,detail+recent.join(""),{mode:0o600});chmodSync(startupLog,0o600);}catch{console.error("Could not save the private startup log.");}
  console.error("Startup stopped before the workspace became ready. Run the local diagnosis command for a redacted error summary.");
  process.exitCode=code&&code!==0?code:1;
 };
 child.once("error",error=>finishFailure(1,null,"Could not launch the local server: "+(error?.message||"unknown spawn error")));
 child.once("close",(code,signal)=>{
  if(!opened){finishFailure(code,signal,"Server process ended without announcing workspace readiness.");return;}
  finished=true;process.exitCode=code??(signal?1:0);
 });
 let stopping=false;
 for(const signal of ["SIGINT","SIGTERM",...(platform==="win32"?[]:["SIGHUP"])])process.on(signal,()=>{
  if(stopping)return;stopping=true;
  if(child.exitCode!==null||child.signalCode!==null)return;
  try{child.kill(signal);}catch{process.exitCode=1;}
 });
 console.log("Keep this window open while working. Closing it stops the local server; approved requests remain in Supabase. Local startup never activates email sends, campaign automation or publishing.");
}
try{await main();}catch(e){console.error(e instanceof Error?e.message:"Local launcher failed.");process.exitCode=1;}
