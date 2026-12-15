import {spawnSync} from "node:child_process";
import {chmodSync,existsSync,mkdirSync,renameSync,unlinkSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {createInterface} from "node:readline/promises";
import {stdin,stdout} from "node:process";
if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("Local backup only.");
if(spawnSync("pg_dump",["--version"],{stdio:"ignore"}).status!==0)throw Error("Install a compatible PostgreSQL client (pg_dump) first.");
const rl=createInterface({input:stdin,output:stdout});
console.log("Export a logical database backup to your private local folder. Contains potentially sensitive business data; no upload or restore is performed.");
console.log("Use the session pooler or direct host from the existing Supabase project's Connect dialog. No password is written into the command or config.");
const host=(await rl.question("Database host: ")).trim(),port=(await rl.question("Port [5432]: ")).trim()||"5432",user=(await rl.question("Database user: ")).trim(),database=(await rl.question("Database name [postgres]: ")).trim()||"postgres";
const confirm=(await rl.question("Type BACKUP to continue: ")).trim();rl.close();
if(confirm!=="BACKUP"){console.log("Cancelled.");process.exit(0);}
if(!/^[a-zA-Z0-9.-]+$/.test(host)||!/^\d{2,5}$/.test(port)||Number(port)>65535||! /^[a-zA-Z0-9._-]+$/.test(user)||! /^[a-zA-Z0-9._-]+$/.test(database))throw Error("Invalid connection details");
const dir=join(homedir(),".config","bennie-studio","backups");mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
const final=join(dir,"bennie-public-"+new Date().toISOString().replace(/[:.]/g,"-")+".dump"),partial=final+".partial";
const result=spawnSync("pg_dump",["--host",host,"--port",port,"--username",user,"--dbname",database,"--password","--format=custom","--schema=public","--no-owner","--no-acl","--file",partial],{stdio:"inherit",env:{...process.env,PGSSLMODE:"require",PGPASSWORD:""}});
if(result.status!==0){if(existsSync(partial))unlinkSync(partial);throw Error("Backup failed. No completed archive was created.");}
chmodSync(partial,0o600);
if(spawnSync("pg_restore",["--list",partial],{stdio:"ignore"}).status!==0){unlinkSync(partial);throw Error("Backup archive verification failed.");}
renameSync(partial,final);console.log("Verified archive: "+final);console.log("Public schema only; auth, vault, storage objects, roles and provider-side data are excluded. Keep this private and use encrypted local storage.");
