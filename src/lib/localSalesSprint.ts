export const SPRINT_START="2026-12-15";
export const SPRINT_DAYS=90;
export const SPRINT_END="2027-03-14";
export const MYT="Asia/Kuala_Lumpur";
export function malaysiaDate(date=new Date()){return new Intl.DateTimeFormat("en-CA",{timeZone:MYT,year:"numeric",month:"2-digit",day:"2-digit"}).format(date);}
export function addDay(day:string,offset:number){const date=new Date(day+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10);}
export const sprintDates=Array.from({length:SPRINT_DAYS},(_,i)=>addDay(SPRINT_START,i));
export const isSprintDate=(day:string)=>sprintDates.includes(day);
// Preserve the original sprint calendar; the cash journal continues independently.
export function isJournalDate(day:string){return /^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=SPRINT_START&&day<="2099-12-31"&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;}
export function journalMonthDates(month:string){if(!/^\d{4}-\d{2}$/.test(month))return [];const first=month+"-01";if(!Number.isFinite(Date.parse(first)))return [];return Array.from({length:31},(_,i)=>addDay(first,i)).filter(d=>d.startsWith(month+"-")&&isJournalDate(d));}
export function monthGoal(month:string){return journalMonthDates(month).length?{month,goal:month==="2026-12"?2000:5000,provisional:month>="2027-02"}:null;}
export function dayWindow(day:string){if(!isJournalDate(day))throw Error("Invalid journal date");return {from:new Date(day+"T00:00:00+08:00").toISOString(),to:new Date(addDay(day,1)+"T00:00:00+08:00").toISOString()};}
export const dailyTargets={qualified:10,personalContacts:5,followups:5,proposals:1};
export const checklist=[["respond","Resolve inbound requests and genuine replies"],["review","Check delivery exceptions and suppression"],["followups","Review priority follow-ups"],["offers","Prepare qualified offers or proposals"],["close","Ask for a decision or agreed next action"],["reconcile","Reconcile receipts and operating costs"]] as const;
export type SprintEntry={day:string;qualified:number;personalContacts:number;followups:number;proposals:number;grossUsd:number|null;costUsd:number|null;evidence:string;notes:string;done:string[]};
export const emptyEntry=(day:string):SprintEntry=>({day,qualified:0,personalContacts:0,followups:0,proposals:0,grossUsd:null,costUsd:null,evidence:"",notes:"",done:[]});
export const verifiedNet=(entry:SprintEntry)=>entry.grossUsd!==null&&entry.costUsd!==null&&entry.evidence.trim()?Math.round((entry.grossUsd-entry.costUsd)*100)/100:null;
export const monthlyGoals=[{month:"2026-12",goal:2000,provisional:false},{month:"2027-01",goal:5000,provisional:false},{month:"2027-02",goal:5000,provisional:true},{month:"2027-03",goal:5000,provisional:true}];
export function monthProgress(entries:SprintEntry[],month:string){const values=entries.filter(e=>e.day.startsWith(month)).map(verifiedNet).filter((x):x is number=>x!==null);return {days:values.length,net:Math.round(values.reduce((a,b)=>a+b,0)*100)/100};}
