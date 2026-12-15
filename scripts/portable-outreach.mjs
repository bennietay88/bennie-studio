import {createHash} from "node:crypto";
import {spawn,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync,chmodSync} from "node:fs";
import {homedir} from "node:os";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {parseEnv} from "node:util";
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
const allowed=new Set(["NODE_ENV","APP_CONFIG_PROFILE","SUPABASE_URL","VITE_SUPABASE_URL","VITE_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","LOCAL_WORKER_PROJECT_REF","LOCAL_OUTREACH_PORT","RESEND_API_KEY","RESEND_FROM_EMAIL","SALES_REPLY_TO","APP_PUBLIC_URL"]);
const template=[
 "# Bennie Outreach private configuration. Do not share or commit.",
 "# Use the existing Supabase project and public anon/publishable key.",
 "NODE_ENV=production","APP_CONFIG_PROFILE=production",
 "LOCAL_WORKER_PROJECT_REF="+projectRef,"SUPABASE_URL="+projectUrl,"VITE_SUPABASE_URL="+projectUrl,
 "VITE_SUPABASE_ANON_KEY=","SUPABASE_SERVICE_ROLE_KEY=",
 "# Only if your existing managed sales provider is not configured:",
 "RESEND_API_KEY=","RESEND_FROM_EMAIL=","SALES_REPLY_TO=",
 "LOCAL_OUTREACH_PORT=4317",""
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
 return Object.fromEntries(names.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
}
function main(){
 if(version!=="26")throw Error("Node.js 26 is required by this release. Install it once, then reopen the launcher.");
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("This launcher is for a trusted local computer only.");
 mkdirSync(dir,{recursive:true,mode:0o700});
 if(!existsSync(configPath)){
  writeFileSync(configPath,template,{flag:"wx",mode:0o600});
  console.log("First-time setup: enter your existing public Supabase key and private server key. Save the file, close it and double-click the launcher again. No email has been sent.");
  if(!background)openFile(configPath);return;
 }
 if(platform!=="win32"&&(statSync(configPath).mode&0o077))chmodSync(configPath,0o600);
 const config=parseEnv(readFileSync(configPath,"utf8"));
 for(const name of Object.keys(config))if(!allowed.has(name))throw Error("Unexpected setting in worker.env: "+name);
 const port=Number(config.LOCAL_OUTREACH_PORT||4317);
 if(config.NODE_ENV!=="production"||config.APP_CONFIG_PROFILE!=="production"||config.LOCAL_WORKER_PROJECT_REF!==projectRef||config.SUPABASE_URL!==projectUrl||config.VITE_SUPABASE_URL!==projectUrl||!isPublicSupabaseKey(config.VITE_SUPABASE_ANON_KEY)||!config.SUPABASE_SERVICE_ROLE_KEY||config.SUPABASE_SERVICE_ROLE_KEY===config.VITE_SUPABASE_ANON_KEY||!Number.isInteger(port)||port<1024||port>65535){
  console.log("Configuration incomplete or project mismatch. Correct the local file, save it and relaunch. Do not paste keys into chat or email.");
  openFile(configPath);return;
 }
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
 const env={...safeEnvironment(),...config};
 const child=spawn(process.execPath,["scripts/start-local-outreach.mjs"],{cwd:root,env,stdio:["inherit","pipe","inherit"]});
 let pending="",opened=false;
 child.stdout.on("data",chunk=>{
  process.stdout.write(chunk);
  pending+=chunk.toString();
  let newline;
  while((newline=pending.indexOf("\n"))>=0){
   const line=pending.slice(0,newline).trim();pending=pending.slice(newline+1);
   if(!opened&&line==="Bennie Outreach Workspace: http://127.0.0.1:"+port){opened=true;if(!background)openBrowser("http://127.0.0.1:"+port);}
  }
  if(pending.length>4096)pending=pending.slice(-4096);
 });
 child.on("error",()=>{console.error("Could not launch the local workspace.");process.exitCode=1;});
 child.on("exit",code=>{process.exitCode=code??0;});
 for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>child.kill(signal));
 console.log("Keep this window open while working. Closing it stops the local server; approved requests remain in Supabase.");
}
try{main();}catch(e){console.error(e instanceof Error?e.message:"Local launcher failed.");process.exitCode=1;}
