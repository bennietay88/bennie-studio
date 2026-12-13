import { z } from "zod";
import { getDb } from "./db";
import { sameOrigin,workerAuthorized,type Owner } from "./access";

export const dynamic = "force-dynamic";
const reply = (data: unknown, status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const input = z.discriminatedUnion("action",[
 z.object({action:z.literal("queue"),businessId:z.string().uuid().nullable(),instruction:z.string().trim().min(1).max(8000)}),
 z.object({action:z.literal("cancel"),id:z.string().uuid()}),
 z.object({action:z.literal("retry"),id:z.string().uuid()}),
 z.object({action:z.literal("updateBusiness"),id:z.string().uuid(),objective:z.string().trim().min(1).max(500),monthlyTarget:z.number().nonnegative().max(100000000).nullable()})
]);

export async function GET(_request:Request,owner:Owner) {
 
 const db=getDb(); if(!db) return reply({error:"Database not configured."},503);
 try {
  const businesses=await db`select id,slug,name,kind,objective,currency,monthly_target from businessos.businesses where enabled order by name`;
  const tasks=await db`select t.id,t.instruction,t.status,t.result,t.error,t.attempts,t.created_at,t.updated_at,b.name as business_name from businessos.tasks t left join businessos.businesses b on b.id=t.business_id order by t.created_at desc limit 100`;
  const counts=await db`select status,count(*)::int as total from businessos.tasks group by status`;
  const worker=await db`select last_seen,state from businessos.worker_state where id='local'`;
  return reply({businesses,tasks,counts,worker:worker[0]||null});
 } catch {return reply({error:"Business OS data unavailable. Verify the reviewed foundation migration and database connection."},503);}
}
export async function POST(request:Request,owner:Owner) {
 
 if(!sameOrigin(request)) return reply({error:"Invalid origin."},403);
 const parsed=input.safeParse(await request.json().catch(()=>null));
 if(!parsed.success) return reply({error:"Invalid request."},400);
 const db=getDb(); if(!db) return reply({error:"Database not configured."},503);
 const data=parsed.data;
 try {
  if(data.action==="updateBusiness"){
   const rows=await db`update businessos.businesses set objective=${data.objective},monthly_target=${data.monthlyTarget} where id=${data.id} and enabled returning id`;
   return rows.length?reply({ok:true}):reply({error:"Business not found."},404);
  }
  return await db.begin(async tx=>{
   if(data.action==="queue"){
    if(data.businessId && !(await tx`select id from businessos.businesses where id=${data.businessId} and enabled`).length) return reply({error:"Business not found."},404);
    const rows=await tx`insert into businessos.tasks (business_id,created_by,instruction) values (${data.businessId},${owner.userId},${data.instruction}) returning id`;
    await tx`insert into businessos.task_events(task_id,event) values(${rows[0].id},'queued')`;
    return reply({ok:true,id:rows[0].id},201);
   }
   const rows=data.action==="cancel"
    ? await tx`update businessos.tasks set status='cancelled',updated_at=now() where id=${data.id} and status='queued' returning id`
    : await tx`update businessos.tasks set status='queued',error=null,result=null,completed_at=null,lease_id=null,lease_until=null,updated_at=now() where id=${data.id} and status in ('blocked','failed') and attempts<3 returning id`;
   if(!rows.length) return reply({error:"Action is not available for this task."},409);
   await tx`insert into businessos.task_events(task_id,event) values(${data.id},${data.action})`;
   return reply({ok:true});
  });
 } catch {return reply({error:"Unable to save. Check the Business OS database setup."},503);}
}
