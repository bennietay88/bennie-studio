import {z} from "zod";
import {createHash} from "node:crypto";
export const LOCAL_CAMPAIGN_KEY="studio_local_followup_policy";
export const LOCAL_AUTO_VERSION="local_permissioned_0410_v1";
export const localCampaignSchema=z.object({
 id:z.string().uuid(),state:z.enum(["active","paused","stopped"]),actorId:z.string().uuid(),
 activatedAt:z.string().datetime({offset:true}),mailbox:z.string().email().max(254),probeId:z.string().uuid(),
 dailyLimit:z.number().int().min(1).max(20)
}).strict();
export type LocalCampaignPolicy=z.infer<typeof localCampaignSchema>;
export async function readLocalCampaignPolicy(db:any):Promise<LocalCampaignPolicy|null>{
 const {data,error}=await db.from("settings").select("content").eq("id",LOCAL_CAMPAIGN_KEY).maybeSingle();
 if(error)throw Error("CAMPAIGN_SETTINGS_UNAVAILABLE");
 if(!data)return null;
 return localCampaignSchema.parse(data.content);
}
// Country-only timezone selection is deliberately conservative; multi-zone
// countries require a future verified per-contact timezone field.
export function campaignSendingWindow(country:unknown,now:Date){
 const zones:Record<string,string>={GB:"Europe/London",MY:"Asia/Kuala_Lumpur",SG:"Asia/Singapore"};
 const zone=zones[String(country||"").toUpperCase()];if(!zone)return false;
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:zone,weekday:"short",hour:"2-digit",hourCycle:"h23"}).formatToParts(now);
 const weekday=parts.find(x=>x.type==="weekday")?.value||"";
 const hour=Number(parts.find(x=>x.type==="hour")?.value);
 return ["Mon","Tue","Wed","Thu","Fri"].includes(weekday)&&hour>=9&&hour<17;
}
export function autoFollowUpCopy(stage:1|2,firstSubject:string,context:{greeting?:string;industryAngle?:string}={}){
 const subject=("Re: "+firstSubject.replace(/^\s*re:\s*/i,"")).slice(0,160);
 const text=stage===1?"Just following up on my earlier note. If improving your website or making it easier for customers to get in touch is something you are considering, I can explain a possible approach before you decide. Would that be useful?":"I'll leave it here rather than keep following up. If a website project becomes relevant in future, you're welcome to get in touch.";
 const greeting=String(context.greeting||"there").replace(/[\r\n{}]/g," ").trim().slice(0,100)||"there";
 const angle=String(context.industryAngle||"").replace(/[\r\n{}]/g," ").trim().slice(0,300);
 const body_text="Hi "+greeting+",\n\n"+(stage===1&&angle?angle+"\n\n":"")+text+"\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just reply and I will stop.";
 const revision=createHash("sha256").update(LOCAL_AUTO_VERSION+":"+stage+"\n"+text).digest("hex").slice(0,16);
 return {subject,body_text,revision};
}
export function autoCopyHash(subject:string,body:string){
 return createHash("sha256").update(subject+"\n"+body).digest("hex");
}
