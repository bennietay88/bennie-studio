import { getDb } from "./db";

export async function createDailyBriefing(ownerId:string|null){
 const db=getDb();if(!db)throw new Error("Database unavailable.");
 return db.begin(async tx=>{
  await tx`select pg_advisory_xact_lock(1820261215)`;
  const existing=await tx`select briefing_on::text,snapshot,task_id,created_at from businessos.daily_briefings where briefing_on=(now() at time zone 'Asia/Kuala_Lumpur')::date`;
  if(existing.length)return existing[0];
  const businesses=await tx`select id,name,objective,currency,monthly_target from businessos.businesses where enabled order by name`;
  const work=await tx`
   select b.id,b.name,
    (select count(*)::int from businessos.growth_items g where g.business_id=b.id and g.priority='high' and g.stage in ('research','ready','testing')) as high_priority_opportunities,
    (select count(*)::int from businessos.execution_items e where e.business_id=b.id and e.stage not in ('done','archived') and e.due_on<(now() at time zone 'Asia/Kuala_Lumpur')::date) as overdue,
    (select count(*)::int from businessos.execution_items e where e.business_id=b.id and e.stage not in ('done','archived') and e.due_on=(now() at time zone 'Asia/Kuala_Lumpur')::date) as due_today,
    (select count(*)::int from businessos.execution_items e where e.business_id=b.id and e.stage='review') as review,
    (select count(*)::int from businessos.campaigns c where c.business_id=b.id and c.status='active') as active_campaigns
   from businessos.businesses b where b.enabled order by overdue desc,due_today desc,high_priority_opportunities desc,b.name`;
  const next=await tx`select b.name as business_name,e.title,e.kind,e.stage,e.due_on::text from businessos.execution_items e join businessos.businesses b on b.id=e.business_id where b.enabled and e.stage not in ('done','archived') and e.due_on<=(now() at time zone 'Asia/Kuala_Lumpur')::date order by e.due_on,e.created_at limit 20`;
  const queue=await tx`select status,count(*)::int as total from businessos.tasks group by status order by status`;
  const snapshot={businesses,work,next,queue,source:"Business OS recorded planning and task data",note:"Not a live sales or market report. Missing data is not zero performance. Due work list limited to 20."};
  const rows=await tx`insert into businessos.daily_briefings(briefing_on,snapshot,created_by) values((now() at time zone 'Asia/Kuala_Lumpur')::date,${JSON.stringify(snapshot)}::jsonb,${ownerId}) returning briefing_on::text,snapshot,task_id,created_at`;
  return rows[0];
 });
}
