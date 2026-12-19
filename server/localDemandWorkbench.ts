import {DEMAND_ROW_LIMIT} from '../src/lib/localCapacity.mjs';
/** Registered only by the loopback local server; no hosted API or schema changes. */
import type {Express,RequestHandler} from 'express';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {demandChannels,demandBlockers,demandMarker,type DemandStore,type DemandRecord} from '../src/lib/localDemandWorkbench.js';
import {newDeal} from '../src/lib/localSalesOperating.js';
import {malaysiaDate} from '../src/lib/localSalesSprint.js';
import {loadOperating,saveOperating,applyOperating} from './localSalesOperating.js';
const uuid=z.string().uuid(),day=z.string().refine(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s);
const url=z.union([z.literal(''),z.string().max(800).url().refine(s=>{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password;})]);
const row=z.object({id:uuid,buyer:z.string().trim().min(1).max(160),service:z.string().trim().min(1).max(160),url,evidence:z.string().trim().max(1800),seen:day,deadline:z.union([z.literal(''),day]),channel:z.enum(demandChannels),budget:z.number().finite().min(0).max(1000000).nullable(),explicit:z.boolean(),fit:z.boolean(),permitted:z.boolean(),nextAction:z.string().trim().max(400),notes:z.string().trim().max(1200),archived:z.boolean()}).strict();
const storeSchema=z.object({revision:z.number().int().nonnegative(),records:z.array(row).max(DEMAND_ROW_LIMIT)}).strict();
const action=z.discriminatedUnion('kind',[z.object({kind:z.literal('save'),revision:z.number().int().nonnegative(),record:row.extend({id:z.union([uuid,z.literal('')])})}).strict(),z.object({kind:z.literal('promote'),revision:z.number().int().nonnegative(),id:uuid}).strict()]);
const file=(dir:string,owner:string)=>join(dir,'buying-demand-'+uuid.parse(owner)+'.json');
export function loadDemandRecords(dir:string,owner:string):DemandStore{try{return storeSchema.parse(JSON.parse(readFileSync(file(dir,owner),'utf8'))) as DemandStore;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {revision:0,records:[]};throw Error('Demand records unreadable; preserve existing file.');}}
function save(dir:string,owner:string,store:DemandStore){const checked=storeSchema.parse(store);mkdirSync(dir,{recursive:true,mode:0o700});const target=file(dir,owner),tmp=target+'.'+randomUUID();writeFileSync(tmp,JSON.stringify(checked,null,2),{mode:0o600,flag:'wx'});renameSync(tmp,target);}
function links(dir:string,owner:string,store:DemandStore){const deals=loadOperating(dir,owner).deals;return Object.fromEntries(store.records.flatMap(r=>{const d=deals.find(d=>d.id===r.id||d.notes.includes(demandMarker(r.id)));return d?[[r.id,d.id]]:[];}));}
export function registerLocalDemandWorkbench({app,authenticate,rateLimit,dir=join(homedir(),'.config','bennie-studio')}:{app:Express;authenticate:RequestHandler;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>RequestHandler;dir?:string}){
 const base='/api/local-workspace/demand';
 app.get(base,authenticate,rateLimit({windowMs:60000,max:40,keyPrefix:'local-demand-read'}),(req:any,res)=>{try{const store=loadDemandRecords(dir,req.user.id);return res.json({store,links:links(dir,req.user.id,store)});}catch{return res.status(503).json({error:'Local acquisition records unavailable; preserve your files.'});}});
 app.post(base,authenticate,rateLimit({windowMs:60000,max:30,keyPrefix:'local-demand-write'}),(req:any,res)=>{try{const owner=req.user.id,body=action.parse(req.body),store=loadDemandRecords(dir,owner);if(body.revision!==store.revision)throw Error('Records changed; refresh before saving.');
 if(body.kind==='save'){const r=body.record;if(r.id&&!store.records.some(x=>x.id===r.id))throw Error('Record not found.');const value=row.parse({...r,id:r.id||randomUUID()}) as DemandRecord;store.records=store.records.filter(x=>x.id!==value.id).concat(value);store.revision++;save(dir,owner,store);return res.json({store,links:links(dir,owner,store)});}
 const r=store.records.find(x=>x.id===body.id);if(!r)throw Error('Record not found.');const operating=loadOperating(dir,owner),existing=operating.deals.find(d=>d.id===r.id||d.notes.includes(demandMarker(r.id)));if(existing)return res.json({store,links:links(dir,owner,store),dealId:existing.id});
 const blockers=demandBlockers(r,malaysiaDate());if(blockers.length)throw Error('Verify before promoting: '+blockers.join(', '));const {receipts,createdAt,updatedAt,...deal}=newDeal();const next=applyOperating(operating,{kind:'deal',revision:operating.revision,deal:{...deal,name:r.buyer,service:r.service,channel:r.channel,source:r.url,nextAction:r.nextAction,nextDate:malaysiaDate(),notes:[demandMarker(r.id),r.evidence,'Observed: '+r.seen,'Deadline: '+(r.deadline||'unknown'),'Buyer budget (not agreed quote): '+(r.budget??'unknown')].join('\n')}},owner);const created=next.deals.find(d=>d.notes.includes(demandMarker(r.id)))!;created.id=r.id;saveOperating(dir,owner,next);const dealId=created.id;return res.json({store,links:links(dir,owner,store),dealId});
 }catch(e){return res.status(400).json({error:e instanceof z.ZodError?'Invalid acquisition record; check field limits and dates.':e instanceof Error?e.message:'Local operation failed.'});}});
}
