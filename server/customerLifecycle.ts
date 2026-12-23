import { calculateCustomerHealth, renewalDaysRemaining } from "../src/lib/automationPolicy.js";

export function lifecycleSnapshot(row:any, now=new Date()){
  const recent=[row.last_enquiry,row.latest_response].some(value=>{
    const age=now.getTime()-Date.parse(value);
    return age>=0 && age<=30*86400000;
  });
  const renewalDays=renewalDaysRemaining({status:"active",renewalDate:row.renewal},now);
  const health=calculateCustomerHealth({
    onboardingComplete:Boolean(row.onboarded_at), websiteLive:Number(row.live)>0,
    paymentHealthy:["active","trialing"].includes(row.subscription_status)&&row.status!=="unpaid",
    recentEngagement:recent, openIssues:Number(row.open_issues), overdueApproval:row.overdue>0,renewalDays
  });
  return {...row,renewalDays,health};
}

export async function customerLifecycle(db:any,persist=false){
  const result=[];
  const now=new Date();
  for(let offset=0;;offset+=200){
    const {data,error}=await db.from("studio_customer_lifecycle").select("*").order("id").range(offset,offset+199);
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
