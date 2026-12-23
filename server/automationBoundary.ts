import {canAutomationExecute,type AutomationAction} from "../src/lib/automationPolicy.js";

const actions:Record<string,AutomationAction>={
  update_lead_status:"internal_task",add_score:"internal_task",add_tag:"internal_task",
  send_email:"outbound_email",notify_team:"outbound_email"
};
export async function requireWorkflowPermission(db:any,businessId:string,nodeType:string){
  if(!businessId||!Object.hasOwn(actions,nodeType))throw Error("Unrecognized automation action");
  const {data,error}=await db.from("businesses").select("automation_mode").eq("id",businessId).single();
  const mode=data?.automation_mode;
  if(error||!["assisted","full"].includes(mode)||!canAutomationExecute(actions[nodeType],mode))
    throw Error("Automation blocked by customer policy. Review the workflow before retrying.");
}
