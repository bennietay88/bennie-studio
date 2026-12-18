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
 "# Bennie Outreach private configuration. Do not share or commit.",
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
async function main(){
 if(version!=="26")throw Error("Node.js 26 is required by this release. Install it once, then reopen the launcher.");
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("This launcher is for a trusted local computer only.");
 mkdirSync(dir,{recursive:true,mode:0o700});
 if(!existsSync(configPath)){
  writeFileSync(configPath,template,{flag:"wx",mode:0o600});
  console.log("First-time setup: enter your existing public Supabase key and private server key. Save the file, close it and double-click the launcher again. No email has been sent.");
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
   console.log("Bennie Outreach Workspace: http://127.0.0.1:"+port);
   console.log("Reusing the running workspace. No additional server or worker started.");
   if(!background)openBrowser("http://127.0.0.1:"+port);return;
  }
  throw Error("A Bennie workspace from this or an earlier release is still active. Double-click Stop Bennie Outreach.command in this folder, then relaunch. It verifies the server before stopping it. Do not remove a live lock.");
 }
 if(lock.state==="unknown")throw Error("Workspace process lock cannot be verified. Preserve it and inspect via maintenance; do not remove it while another server may be running.");
 if(lock.state==="stale")console.log("Previous session ended without releasing its lock. The server will automatically preserve and recover the dead-process lock when it starts.");
 console.log("[1/3] Runtime and private configuration validated (Node "+process.version+").");
 const fingerprint=createHash("sha256").update(readFileSync("package-lock.json")).update(platform+":"+process.arch+":"+version).digest("hex");
 const marker=join(root,"node_modules",".bennie-outreach-install");
 if(!existsSync(marker)||readFileSync(marker,"utf8")!==fingerprint||!existsSync(join(root,"node_modules","tsx","package.json"))||!existsSync(join(root,"node_modules","vite","bin","vite.js"))){
  console.log("Preparing dependencies for this computer. Internet access is required on first launch or after an update.");
  const env={...safeEnvironment(),NODE_ENV:"development"};
  const cmd=platform==="win32"?"cmd.exe":"npm";
  const args=platform==="win32"?["/d","/s","/c","npm ci --include=dev"]:["ci","--include=dev"];
  const installed=spawnSync(cmd,args,{cwd:root,env,stdio:"inherit"});
  if(installed.status!==0)throw Error("Dependency installation failed. Check Node.js/npm and internet connectivity, then relaunch.");
  writeFileSync(marker,fingerprint,{mode:0o600});
 }
 console.log("[2/3] Locked dependencies ready. Building local interface...");
 const env={...safeEnvironment(),...config};
 const child=spawn(process.execPath,["scripts/start-local-outreach.mjs"],{cwd:root,env,stdio:["inherit","pipe","pipe"]});
 let opened=false,finished=false,buffered={stdout:"",stderr:""},recent=[],recentBytes=0;
 const privateValues=Object.entries(config).filter(([name,value])=>/KEY|TOKEN|SECRET|PASSWORD/i.test(name)&&typeof value==="string"&&value.length>=6).map(([,value])=>value).sort((a,b)=>b.length-a.length);
 const redact=value=>privateValues.reduce((result,secret)=>result.replaceAll(secret,"[redacted]"),value);
 const remember=(stream,line)=>{
  const safe=redact(line);recent.push("["+stream+"] "+safe);recentBytes+=safe.length;
  while(recentBytes>80000&&recent.length>1)recentBytes-=recent.shift().length;
  if(stream==="stdout"&&!opened&&safe.includes("Bennie Outreach Workspace: http://127.0.0.1:"+port)){opened=true;if(!background)openBrowser("http://127.0.0.1:"+port);}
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
  console.error("Startup stopped before the workspace became ready. Run Diagnose Revenue OS.command to see the redacted error summary.");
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
 console.log("Keep this window open while working. Closing it stops the local server; approved requests remain in Supabase.");
}
try{await main();}catch(e){console.error(e instanceof Error?e.message:"Local launcher failed.");process.exitCode=1;}
