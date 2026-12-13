import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { sameOrigin,workerAuthorized,type Owner } from "./access";

export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const input=z.discriminatedUnion("action",[
 z.object({action:z.literal("claim")}),
 z.object({action:z.literal("finish"),id:z.string().uuid(),leaseId:z.string().uuid(),status:z.enum(["completed","blocked","failed"]),output:z.string().max(60000)})
]);
export async function POST(request:Request){
 if(!workerAuthorized(request)) return reply({error:"Worker authentication required."},401);
 const parsed=input.safeParse(await request.json().catch(()=>null));
 if(!parsed.success) return reply({error:"Invalid worker request."},400);
 const db=getDb();if(!db)return reply({error:"Database unavailable."},503);
 const data=parsed.data;
 try {
  return await db.begin(async tx=>{
   // One execution at a time, even with multiple polling workers.
   await tx`select pg_advisory_xact_lock(1820261214)`;
   const stale=await tx`update businessos.tasks set status='blocked',error='Worker lease expired; review before retry.',lease_id=null,lease_until=null,updated_at=now() where status='running' and lease_until<=now() returning id`;
   for(const row of stale) await tx`insert into businessos.task_events(task_id,event) values(${row.id},'lease_expired')`;
   if(data.action==="claim"){
    if(process.env.BUSINESSOS_WORKER_PAUSED==="true")return reply({task:null,paused:true});
    const daily=await tx`select count(*)::int as total from businessos.task_events where event='claimed' and created_at>=date_trunc('day',now() at time zone 'Asia/Kuala_Lumpur') at time zone 'Asia/Kuala_Lumpur'`;
    if(Number(daily[0]?.total??0)>=20)return reply({task:null,paused:true});
    const running=await tx`select id from businessos.tasks where status='running' limit 1`;
    if(running.length) return reply({task:null,busy:true});
    const leaseId=randomUUID();
    const rows=await tx`update businessos.tasks set status='running',attempts=attempts+1,lease_id=${leaseId},lease_until=now()+interval '15 minutes',updated_at=now() where id=(select id from businessos.tasks where status='queued' and attempts<3 order by created_at for update skip locked limit 1) returning id,business_id,instruction`;
    const task=rows[0];
    await tx`insert into businessos.worker_state(id,last_seen,state) values('local',now(),${task?'running':'idle'}) on conflict(id) do update set last_seen=excluded.last_seen,state=excluded.state`;
    if(!task) return reply({task:null});
    const businesses=task.business_id ? await tx`select name,kind,objective,currency,monthly_target from businessos.businesses where id=${task.business_id}` : await tx`select name,kind,objective,currency,monthly_target from businessos.businesses where enabled order by name`;
    await tx`insert into businessos.task_events(task_id,event) values(${task.id},'claimed')`;
    return reply({task:{id:task.id,leaseId,instruction:task.instruction,businesses}});
   }
   const rows=await tx`update businessos.tasks set status=${data.status},result=${data.status==="completed"?data.output:null},error=${data.status==="completed"?null:data.output},lease_id=null,lease_until=null,updated_at=now(),completed_at=now() where id=${data.id} and status='running' and lease_id=${data.leaseId} and lease_until>now() returning id`;
   if(!rows.length)return reply({error:"Task lease invalid or expired."},409);
   await tx`insert into businessos.task_events(task_id,event) values(${data.id},${data.status})`;
   await tx`update businessos.worker_state set last_seen=now(),state=${data.status==="blocked"?"blocked":"idle"} where id='local'`;
   return reply({ok:true});
  });
 }catch{return reply({error:"Worker database operation failed."},503);}
}
