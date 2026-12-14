import { getDb } from "./db";
import { sameOrigin,workerAuthorized,type Owner } from "./access";

export const dynamic = "force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request,owner:Owner){
 
 const db=getDb();if(!db)return reply({error:"Database unavailable."},503);
 const raw=new URL(request.url).searchParams.get("days")||"30";
 if(!["7","30","90"].includes(raw))return reply({error:"Choose 7, 30 or 90 days."},400);
 const days=Number(raw);
 try {
  const totals=await db`
   with sessions as (
    select session_id,
     count(*) filter(where event_name='page_view')::int as views,
     bool_or(event_name in ('lead_created','contact_form_submitted')) as lead,
     bool_or(event_name='checkout_started') as checkout,
     bool_or(event_name='payment_completed' and order_id is not null) as paid
    from public.analytics_events
    where occurred_at>=now()-${days}*interval '1 day'
      and coalesce(path,'') !~ '^/(admin|businessos|portal|onboarding|proposal|draft|demo|samples|mobile|api)(/|$)'
    group by session_id
   )
   select count(*) filter(where views>0)::int as sessions,
    coalesce(sum(views),0)::int as pageviews,
    count(*) filter(where views>0 and lead)::int as lead_sessions,
    count(*) filter(where views>0 and checkout)::int as checkout_sessions,
    count(*) filter(where views>0 and paid)::int as paid_sessions
   from sessions`;
  const sources=await db`
   with first_page as (
    select distinct on(session_id) session_id,coalesce(nullif(source,''),'direct') as source
    from public.analytics_events where occurred_at>=now()-${days}*interval '1 day'
      and event_name='page_view'
      and coalesce(path,'') !~ '^/(admin|businessos|portal|onboarding|proposal|draft|demo|samples|mobile|api)(/|$)'
    order by session_id,occurred_at,id
   ), outcomes as (
    select session_id,bool_or(event_name in ('lead_created','contact_form_submitted')) as lead
    from public.analytics_events where occurred_at>=now()-${days}*interval '1 day'
      and coalesce(path,'') !~ '^/(admin|businessos|portal|onboarding|proposal|draft|demo|samples|mobile|api)(/|$)'
    group by session_id
   )
   select f.source,count(*)::int as sessions,count(*) filter(where o.lead)::int as lead_sessions
   from first_page f join outcomes o using(session_id)
   group by f.source order by sessions desc,f.source limit 20`;
  const landingPages=await db`
   with first_page as (
    select distinct on(session_id) session_id,split_part(split_part(coalesce(path,'/'),'?',1),'#',1) as landing_page
    from public.analytics_events where occurred_at>=now()-${days}*interval '1 day'
     and event_name='page_view'
     and coalesce(path,'') !~ '^/(admin|businessos|portal|onboarding|proposal|draft|demo|samples|mobile|api)(/|$)'
    order by session_id,occurred_at,id
   ), outcomes as (
    select session_id,bool_or(event_name in ('lead_created','contact_form_submitted')) as lead
    from public.analytics_events where occurred_at>=now()-${days}*interval '1 day'
     and coalesce(path,'') !~ '^/(admin|businessos|portal|onboarding|proposal|draft|demo|samples|mobile|api)(/|$)'
    group by session_id
   )
   select f.landing_page,count(*)::int as sessions,count(*) filter(where o.lead)::int as lead_sessions
   from first_page f join outcomes o using(session_id)
   group by f.landing_page order by sessions desc,f.landing_page limit 20`;
  return reply({business:"SiteFoundry",source:"First-party analytics_events",days,asOf:new Date().toISOString(),totals:totals[0],sources,landingPages});
 }catch{return reply({error:"SiteFoundry analytics unavailable. Verify the existing analytics schema and database connection."},503);}
}
