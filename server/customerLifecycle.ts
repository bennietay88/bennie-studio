import { calculateCustomerHealth, renewalDaysRemaining } from "../src/lib/automationPolicy.js";

export function lifecycleSnapshot(row:any, now=new Date()){
  const engagement=[
    {source:"Customer approval response",at:row.approved_or_revised_at},
    {source:"Customer support message",at:row.customer_message_at}
  ].filter(e=>Number.isFinite(Date.parse(e.at))&&Date.parse(e.at)<=now.getTime())
   .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0]??null;
  const recent=Boolean(engagement&&now.getTime()-Date.parse(engagement.at)<=30*86400000);
  const renewalDays=renewalDaysRemaining({status:"active",renewalDate:row.renewal},now);
  const health=calculateCustomerHealth({
    onboardingComplete:Boolean(row.onboarded_at), websiteLive:Number(row.live)>0,
    paymentHealthy:["active","trialing"].includes(row.subscription_status)&&row.status!=="unpaid",
    recentEngagement:recent, openIssues:Number(row.open_issues), overdueApproval:row.overdue>0,renewalDays
  });
  if(recent&&engagement)health.reasons.push(engagement.source+" · "+engagement.at.slice(0,10));
  const [owner,action,href]=
    ["past_due","unpaid"].includes(row.subscription_status)||row.status==="unpaid"
      ? ["Billing","Review failed payment and grace period","/admin/operations"]
    : row.overdue>0 ? ["Delivery","Follow up on overdue approval","/admin/projects"]
    : row.open_issues>0 ? ["Support","Resolve open support requests","/admin/support"]
    : !row.onboarded_at ? ["Onboarding","Review missing onboarding details","/admin/client-onboarding"]
    : !Number(row.live) ? ["Delivery","Check launch blockers and assign the next milestone","/admin/projects"]
    : renewalDays!=null&&renewalDays<=30 ? ["Retention","Review renewal terms and confirm the decision date","/admin/operations"]
    : !recent ? ["Retention","Review recent contact and plan a customer check-in","/admin/operations"]
    : ["Account","Review monthly results","/admin/operations"];
  health.recommendedAction=action;
  return {...row,engagement,renewalDays,health,priority:{owner,action,href,urgent:health.score<45||row.overdue>0}};
}

export async function customerLifecycle(db:any,persist=false){
  const result=[];
  const now=new Date();
  for(let offset=0;;offset+=200){
    const {data,error}=await db.from("studio_engagement").select("*").order("id").range(offset,offset+199);
    if(error)throw error;
    for(const row of data){
      const item=lifecycleSnapshot(row,now);
      if(persist&&["full","assisted"].includes(row.automation_mode)){
        const {error:writeError}=await db.from("businesses").update({
          customer_health_score:item.health.score,customer_health_status:item.health.status,
          customer_health_reasons:item.health.reasons,customer_health_calculated_at:now.toISOString()
        }).eq("id",row.id).eq("automation_mode",row.automation_mode);
        if(writeError)throw writeError;
      }
      result.push(item);
    }
    if(data.length<200)return result;
  }
}
