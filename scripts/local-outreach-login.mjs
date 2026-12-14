import {existsSync,mkdirSync,writeFileSync,unlinkSync} from "node:fs";
import {homedir,userInfo} from "node:os";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const uid=userInfo().uid,label="com.benniestudio.localoutreach";
const agents=join(homedir(),"Library","LaunchAgents"),plist=join(agents,label+".plist");
const logdir=join(homedir(),".config","bennie-studio");
const domain="gui/"+uid;
function run(args){return spawnSync("/bin/launchctl",args,{stdio:"inherit"}).status===0;}
function xml(v){return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
if(process.platform!=="darwin"){console.error("This optional login launcher is macOS-only.");process.exit(1);}
const action=process.argv[2];
if(action==="disable"){
 run(["bootout",domain+"/"+label]);
 if(existsSync(plist))unlinkSync(plist);
 console.log("Login startup removed. Shared campaign settings are unchanged; pause/stop them in the workspace if needed.");
}else if(action==="enable"&&process.argv.includes("--confirm")){
 if(!existsSync(join(logdir,"worker.env"))||!existsSync(join(root,"node_modules",".bennie-outreach-install")))throw Error("Complete first-run setup and dependency installation first.");
 if(process.versions.node.split(".")[0]!=="26")throw Error("Node.js 26 required.");
 mkdirSync(agents,{recursive:true,mode:0o700});mkdirSync(logdir,{recursive:true,mode:0o700});
 if(existsSync(plist))throw Error("Disable existing login startup before reinstalling.");
 const content='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>'+label+'</string><key>ProgramArguments</key><array><string>'+xml(process.execPath)+'</string><string>'+xml(join(root,"scripts","portable-outreach.mjs"))+'</string></array><key>WorkingDirectory</key><string>'+xml(root)+'</string><key>RunAtLoad</key><true/><key>EnvironmentVariables</key><dict><key>PATH</key><string>'+xml(process.env.PATH||"/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin")+'</string></dict><key>StandardOutPath</key><string>'+xml(join(logdir,"outreach-login.log"))+'</string><key>StandardErrorPath</key><string>'+xml(join(logdir,"outreach-login-error.log"))+'</string></dict></plist>';
 writeFileSync(plist,content,{flag:"wx",mode:0o600});
 console.log("Login startup configured for the next login. It will not start a second process now. If the approved campaign is active at next login, due eligible follow-ups may run. To disable, use the Remove Login Startup launcher.");
}else{console.error("Choose enable --confirm or disable.");process.exit(1);}
