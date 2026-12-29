import {mkdir,readFile,rename,writeFile,chmod,readdir} from "node:fs/promises";
import path from "node:path";
import {homedir} from "node:os";
import {randomUUID} from "node:crypto";
import {mergeProjects,type Project} from "../src/lib/localProjectDiscovery.js";

export const projectCountries=["GB","SG","MY","AU","US","CA"] as const;
export type ProjectCountry=typeof projectCountries[number];
export type ProjectStore={
 version:1;
 ownerId:string;
 projects:Project[];
 scheduleHours:number;
 targetCountries:ProjectCountry[];
 updatedAt:string;
 lastDiscoveryAt:string|null;
 lastDiscoveryCount:number;
 unavailableSources:string[];
};
const allowedIntervals=[0,1,3,6,12];
const fresh=(ownerId:string):ProjectStore=>({version:1,ownerId,projects:[],scheduleHours:0,targetCountries:[...projectCountries],updatedAt:new Date().toISOString(),lastDiscoveryAt:null,lastDiscoveryCount:0,unavailableSources:[]});
function fileFor(ownerId:string){
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(ownerId))throw Error("INVALID_PROJECT_OWNER");
 return path.join(homedir(),".config","bennie-studio","project-discovery",ownerId+".json");
}
export async function readLocalProjectStore(ownerId:string):Promise<ProjectStore>{
 const file=fileFor(ownerId);
 try{
  const parsed=JSON.parse(await readFile(file,"utf8"));
  if(parsed?.version!==1||parsed.ownerId!==ownerId||!Array.isArray(parsed.projects))return fresh(ownerId);
  const projects=mergeProjects([],parsed.projects.slice(0,500));
  return {...fresh(ownerId),...parsed,projects,scheduleHours:allowedIntervals.includes(parsed.scheduleHours)?parsed.scheduleHours:0,targetCountries:Array.isArray(parsed.targetCountries)?projectCountries.filter(c=>parsed.targetCountries.includes(c)):[...projectCountries]};
 }catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")return fresh(ownerId);throw error;}
}
const writes=new Map<string,Promise<unknown>>();
async function atomicWrite(ownerId:string,data:ProjectStore){
 const file=fileFor(ownerId),dir=path.dirname(file),temp=file+"."+randomUUID()+".tmp";
 await mkdir(dir,{recursive:true,mode:0o700});await chmod(dir,0o700);
 try{
  await writeFile(temp,JSON.stringify(data),{encoding:"utf8",mode:0o600,flag:"wx"});
  await rename(temp,file);await chmod(file,0o600);
 }catch(error){throw error;}
}
export async function saveLocalProjectStore(ownerId:string,input:{projects:unknown;scheduleHours?:unknown;targetCountries?:unknown}):Promise<ProjectStore>{
 const previous=writes.get(ownerId)?.catch(()=>undefined)||Promise.resolve();
 const next=previous.then(async()=>{
  const current=await readLocalProjectStore(ownerId);
  if(!Array.isArray(input.projects)||input.projects.length>500)throw Error("PROJECT_LIMIT_EXCEEDED");
  const rows=mergeProjects([],input.projects as Partial<Project>[]);
  if(rows.length!==input.projects.length)throw Error("INVALID_OR_DUPLICATE_PROJECT_RECORD");
  const merged=new Map<string,Project>(current.projects.map(row=>[row.url,row] as const));
  for(const row of rows)merged.set(row.url,row);
  if(merged.size>500)throw Error("PROJECT_LIMIT_EXCEEDED");
  const scheduleHours=input.scheduleHours===undefined?current.scheduleHours:Number(input.scheduleHours);
  if(!allowedIntervals.includes(scheduleHours))throw Error("INVALID_PROJECT_SCHEDULE");
  const targetCountries=input.targetCountries===undefined?current.targetCountries:Array.isArray(input.targetCountries)?projectCountries.filter(c=>(input.targetCountries as unknown[]).includes(c)):[];
  if(input.targetCountries!==undefined&&(!Array.isArray(input.targetCountries)||targetCountries.length!==(input.targetCountries as unknown[]).length))throw Error("INVALID_PROJECT_COUNTRIES");
  const updated={...current,projects:[...merged.values()],scheduleHours,targetCountries,updatedAt:new Date().toISOString()};
  await atomicWrite(ownerId,updated);return updated;
 });
 writes.set(ownerId,next);
 try{return await next;}finally{if(writes.get(ownerId)===next)writes.delete(ownerId);}
}
export async function updateLocalProjectStore(ownerId:string,mutate:(current:ProjectStore)=>ProjectStore|Promise<ProjectStore>){
 const previous=writes.get(ownerId)?.catch(()=>undefined)||Promise.resolve();
 const next=previous.then(async()=>{
  const current=await readLocalProjectStore(ownerId),changed=await mutate(current);
  if(changed.ownerId!==ownerId||changed.version!==1||changed.projects.length>500)throw Error("INVALID_PROJECT_STORE_UPDATE");
  const updated={...changed,updatedAt:new Date().toISOString()};
  await atomicWrite(ownerId,updated);return updated;
 });
 writes.set(ownerId,next);
 try{return await next;}finally{if(writes.get(ownerId)===next)writes.delete(ownerId);}
}

export async function listLocalProjectOwners():Promise<string[]>{
 const dir=path.join(homedir(),".config","bennie-studio","project-discovery");
 try{
  const files=await readdir(dir,{withFileTypes:true});
  return files.filter(entry=>entry.isFile()&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.json$/i.test(entry.name)).map(entry=>entry.name.slice(0,-5));
 }catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")return [];throw error;}
}
