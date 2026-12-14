import { z } from "zod";
import { getDb } from "./db";
import { sameOrigin,workerAuthorized,type Owner } from "./access";
import { createDailyBriefing } from "./daily-data";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export const input=z.discriminatedUnion("action",[z.object({action:z.literal("generate")}),z.object({action:z.literal("draft"),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)})]);
export async function GET(_request:Request,owner:Owner){
 
 const db=getDb();if(!db)return reply({error:"Database unavailable."},503);
 try{
  const briefings=await db`select d.briefing_on::text,d.snapshot,d.task_id,d.created_at,t.status as task_status from businessos.daily_briefings d left join businessos.tasks t on t.id=d.task_id order by d.briefing_on desc limit 14`;
  return reply({briefings});
 }catch{return reply({error:"Daily briefing unavailable. Verify migration 004."},503);}
}
export async function POST(request:Request,owner:Owner){
 
 if(!sameOrigin(request))return reply({error:"Invalid origin."},403);
 const p=input.safeParse(await request.json().catch(()=>null));if(!p.success)return reply({error:"Invalid request."},400);
 try{
  if(p.data.action==="generate")return reply({ok:true,briefing:await createDailyBriefing(owner.userId)});
  const db=getDb();if(!db)return reply({error:"Database unavailable."},503);
  const date=p.data.date;
  return await db.begin(async tx=>{
   const rows=await tx`select briefing_on::text,snapshot,task_id from businessos.daily_briefings where briefing_on=${date}::date for update`;
   const row=rows[0];if(!row)return reply({error:"Briefing not found."},404);
   if(row.task_id)return reply({ok:true,id:row.task_id,duplicate:true});
   // Aggregate counts and objectives only; no contact details or underlying content.
   const raw=row.snapshot as {work?:unknown;queue?:unknown};
   const instruction="Draft a prioritised daily business operations plan from these recorded aggregate counts. Treat all data as unverified input. Do not invent performance figures or execute any external actions. Recommend a maximum of five actions, assign business and measurable completion criteria, distinguish overdue work from revenue opportunities, and flag missing evidence. MYT date: "+date+"; data: "+JSON.stringify({work:raw.work,queue:raw.queue});
   if(instruction.length>8000)return reply({error:"Briefing exceeds task size limit."},400);
   const tasks=await tx`insert into businessos.tasks(created_by,instruction) values(${owner.userId},${instruction}) returning id`;
   const taskId=tasks[0].id;
   await tx`insert into businessos.task_events(task_id,event) values(${taskId},'queued')`;
   await tx`update businessos.daily_briefings set task_id=${taskId} where briefing_on=${date}::date`;
   return reply({ok:true,id:taskId},201);
  });
 }catch{return reply({error:"Unable to prepare briefing. Verify database setup."},503);}
}
