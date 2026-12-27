// Backward-compatible command adapter. All login startup changes are owned by
// macos-login-startup.mjs so old and new launchers cannot create separate agents.
import {spawnSync} from "node:child_process";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const action=process.argv[2];
if(action==="enable"&&!process.argv.includes("--confirm"))throw Error("Explicit --confirm is required");
const mapped=action==="enable"?"install":action==="disable"?"remove":null;
if(!mapped)throw Error("Choose enable --confirm or disable.");
const target=resolve(dirname(fileURLToPath(import.meta.url)),"macos-login-startup.mjs");
const result=spawnSync(process.execPath,[target,mapped],{stdio:"inherit"});
if(result.error)throw result.error;
process.exit(result.status??1);
