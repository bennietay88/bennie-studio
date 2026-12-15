import {existsSync,mkdirSync,writeFileSync,chmodSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {homedir} from "node:os";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
if(process.platform!=="darwin"||process.versions.node.split(".")[0]!=="26")throw Error("macOS and Node 26 required");
const action=process.argv[2];if(!["install","remove"].includes(action||""))throw Error("Use install or remove");
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const label="com.bennie.studio.localops";
const dir=join(homedir(),"Library","LaunchAgents");
const config=join(homedir(),".config","bennie-studio");
const plist=join(dir,label+".plist"),domain="gui/"+process.getuid();
const xml=(s)=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const ctl=(args)=>spawnSync("/bin/launchctl",args,{stdio:"inherit"});
if(action==="remove"){
 ctl(["bootout",domain+"/"+label]);if(existsSync(plist)){const {unlinkSync}=await import("node:fs");unlinkSync(plist);}
 console.log("Removed login startup. Database routing is unchanged.");process.exit(0);
}
if(!existsSync(join(config,"worker.env")))throw Error("Launch and configure the application first.");
mkdirSync(dir,{recursive:true,mode:0o700});mkdirSync(config,{recursive:true,mode:0o700});
const log=join(config,"local-operations.log");writeFileSync(log,"",{flag:"a",mode:0o600});chmodSync(log,0o600);
const pathEnv=dirname(process.execPath)+":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
const content='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>'+label+'</string><key>ProgramArguments</key><array><string>'+xml(process.execPath)+'</string><string>'+xml(join(root,"scripts","portable-outreach.mjs"))+'</string><string>--background</string></array><key>WorkingDirectory</key><string>'+xml(root)+'</string><key>RunAtLoad</key><true/><key>EnvironmentVariables</key><dict><key>PATH</key><string>'+xml(pathEnv)+'</string></dict><key>StandardOutPath</key><string>'+xml(log)+'</string><key>StandardErrorPath</key><string>'+xml(log)+'</string></dict></plist>';
ctl(["bootout",domain+"/"+label]);
writeFileSync(plist,content,{mode:0o600});chmodSync(plist,0o600);
const result=ctl(["bootstrap",domain,plist]);if(result.status!==0)throw Error("Login startup installation failed");
console.log("Login startup installed. Keep this application folder in place. Existing policy and consent safeguards remain active.");
