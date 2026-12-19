import {addDay,verifiedNet,type SprintEntry} from "./localSalesSprint.js";
export const stages=["qualified","contacted","discovery","proposal","negotiation","payment_pending","won","lost"] as const;
export const channels=["website_inbound","email","local_business","freelance","facebook_group","linkedin","referral","existing_customer","other"] as const;
export const deliveryStages=["not_started","onboarding","in_progress","awaiting_customer","ready","delivered","support"] as const;
export const stageChance:Record<typeof stages[number],number>={qualified:.1,contacted:.15,discovery:.3,proposal:.5,negotiation:.65,payment_pending:.85,won:1,lost:0};
export type Receipt={id:string;day:string;amount:number;reference:string};
export type Deal={id:string;name:string;service:string;channel:typeof channels[number];stage:typeof stages[number];source:string;leadId:string;prospectId:string;quote:number|null;estimatedCost:number|null;actualCost:number|null;costEvidence:string;minutes:number;acquisitionCost:number;nextAction:string;nextDate:string;proposal:string;notes:string;lossReason:string;delivery:typeof deliveryStages[number];deliveryDue:string;deliveryNotes:string;renewalDate:string;receipts:Receipt[];createdAt:string;updatedAt:string};
export type Forecast={goal:number;dealValue:number;margin:number;fixed:number;conversion:number};
export type Experiment={id:string;name:string;hypothesis:string;channel:typeof channels[number];start:string;end:string;metric:string;result:string;decision:string};
export type OperatingStore={version:1;revision:number;deals:Deal[];forecast:Forecast;experiments:Experiment[]};
export const defaultForecast:Forecast={goal:5000,dealValue:500,margin:85,fixed:200,conversion:10};
export const label=(s:string)=>s.replaceAll("_"," ");
export const cents=(n:number)=>Math.round(n*100)/100;
export const paid=(d:Deal)=>cents(d.receipts.reduce((s,r)=>s+r.amount,0));
export const balance=(d:Deal)=>d.quote===null?null:cents(Math.max(0,d.quote-paid(d)));
export const openDeal=(d:Deal)=>!["won","lost"].includes(d.stage);
export function newDeal():Deal{return {id:"",name:"",service:"",channel:"other",stage:"qualified",source:"",leadId:"",prospectId:"",quote:null,estimatedCost:null,actualCost:null,costEvidence:"",minutes:0,acquisitionCost:0,nextAction:"",nextDate:"",proposal:"",notes:"",lossReason:"",delivery:"not_started",deliveryDue:"",deliveryNotes:"",renewalDate:"",receipts:[],createdAt:"",updatedAt:""};}
export function forecastPlan(f:Forecast){if(!Number.isFinite(f.goal+f.dealValue+f.margin+f.fixed+f.conversion)||f.goal<0||f.fixed<0||f.dealValue<=0||f.margin<=0||f.margin>100||f.conversion<=0||f.conversion>100)throw Error("Invalid forecast assumptions");const sales=Math.ceil((f.goal+f.fixed)/(f.dealValue*f.margin/100));return {sales,opportunities:Math.ceil(sales/(f.conversion/100)),gross:cents(sales*f.dealValue),net:cents(sales*f.dealValue*f.margin/100-f.fixed)};}
export function pipelineSummary(deals:Deal[]){const open=deals.filter(openDeal);return {open:open.length,unpriced:open.filter(d=>d.quote===null).length,quoted:cents(open.reduce((s,d)=>s+(d.quote??0),0)),weighted:cents(open.reduce((s,d)=>s+(d.quote??0)*stageChance[d.stage],0)),cash:cents(deals.reduce((s,d)=>s+paid(d),0)),won:deals.filter(d=>d.stage==="won").length,lost:deals.filter(d=>d.stage==="lost").length,pending:cents(deals.filter(d=>d.stage==="payment_pending"||d.stage==="won").reduce((s,d)=>s+(balance(d)??0),0))};}
export function nextActions(deals:Deal[],today:string){return deals.flatMap(d=>{
 const due=d.nextDate&&d.nextDate<=today,delivery=d.stage==="won"&&d.delivery!=="delivered"&&d.delivery!=="support"&&d.deliveryDue&&d.deliveryDue<=today,renewal=d.stage==="won"&&d.renewalDate&&d.renewalDate<=today;
 if(d.stage==="lost")return [];
 const result:{id:string;kind:string;title:string;action:string;date:string;rank:number}[]=[];
 if(delivery)result.push({id:d.id,kind:"delivery",title:d.name,action:"Resolve delivery: "+label(d.delivery),date:d.deliveryDue,rank:0});
 if(d.stage==="payment_pending"||d.stage==="won"&&(balance(d)??0)>0)result.push({id:d.id,kind:"payment",title:d.name,action:d.nextAction||"Verify payment and agree next step",date:d.nextDate,rank:due?1:5});
 if(openDeal(d)&&d.stage!=="payment_pending")result.push({id:d.id,kind:"sales",title:d.name,action:d.nextAction||"Define next action",date:d.nextDate,rank:due?(["negotiation","proposal","discovery"].includes(d.stage)?2:3):!d.nextDate?4:6});
 if(renewal)result.push({id:d.id,kind:"renewal",title:d.name,action:"Review renewal or further customer needs",date:d.renewalDate,rank:4});
 return result;
 }).sort((a,b)=>a.rank-b.rank||a.date.localeCompare(b.date)||a.title.localeCompare(b.title));}
export function channelSummary(deals:Deal[]){return channels.map(channel=>{const rows=deals.filter(d=>d.channel===channel),won=rows.filter(d=>d.stage==="won").length,lost=rows.filter(d=>d.stage==="lost").length;return {channel,count:rows.length,won,lost,winRate:won+lost?won/(won+lost):null,minutes:rows.reduce((s,d)=>s+d.minutes,0),cost:cents(rows.reduce((s,d)=>s+d.acquisitionCost,0)),cash:cents(rows.reduce((s,d)=>s+paid(d),0)),unpriced:rows.filter(d=>d.quote===null).length,knownContribution:cents(rows.filter(d=>d.actualCost!==null&&d.costEvidence).reduce((s,d)=>s+paid(d)-d.actualCost!-d.acquisitionCost,0)),missingCost:rows.filter(d=>paid(d)>0&&(d.actualCost===null||!d.costEvidence)).length};});}
export function weeklyReview(entries:SprintEntry[],end:string){const start=addDay(end,-6),rows=entries.filter(e=>e.day>=start&&e.day<=end),verified=rows.map(verifiedNet).filter((v):v is number=>v!==null);return {start,end,days:rows.length,reconciled:verified.length,net:verified.length?cents(verified.reduce((s,n)=>s+n,0)):null,qualified:rows.reduce((s,e)=>s+e.qualified,0),contacts:rows.reduce((s,e)=>s+e.personalContacts,0),followups:rows.reduce((s,e)=>s+e.followups,0),proposals:rows.reduce((s,e)=>s+e.proposals,0)};}
