export type ProjectCosts={planned_minutes:number|null;actual_minutes:number|null;hourly_cost_minor:number|null;planned_direct_minor:number|null;actual_direct_minor:number|null;actual_costs_complete:boolean;evidence:string};
export function parseProjectCosts(value:unknown):ProjectCosts|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const x=value as Record<string,unknown>;
 const keys=[["planned_minutes",600000],["actual_minutes",600000],["hourly_cost_minor",1000000],["planned_direct_minor",100000000],["actual_direct_minor",100000000]] as const;
 for(const [key,max] of keys)if(x[key]!==null&&(!Number.isSafeInteger(x[key])||Number(x[key])<0||Number(x[key])>max))return null;
 if(typeof x.actual_costs_complete!=="boolean"||typeof x.evidence!=="string"||x.evidence.trim().length<10||x.evidence.length>2000)return null;
 if(x.actual_costs_complete&&[x.actual_minutes,x.hourly_cost_minor,x.actual_direct_minor].some(v=>v===null))return null;
 return {...Object.fromEntries(keys.map(([key])=>[key,x[key]])),actual_costs_complete:x.actual_costs_complete,evidence:x.evidence.trim()} as ProjectCosts;
}
export function projectCostSummary(quoteMinor:number,c:ProjectCosts|null){
 if(!Number.isSafeInteger(quoteMinor)||quoteMinor<=0||!c)return {plannedCostMinor:null,plannedContributionMinor:null,plannedMarginPercent:null,actualCostMinor:null,quoteLessRecordedCostsMinor:null};
 const sum=(minutes:number|null,direct:number|null)=>minutes===null||direct===null||c.hourly_cost_minor===null?null:Math.round(minutes*c.hourly_cost_minor/60)+direct;
 const planned=sum(c.planned_minutes,c.planned_direct_minor),actual=sum(c.actual_minutes,c.actual_direct_minor);
 return {plannedCostMinor:planned,plannedContributionMinor:planned===null?null:quoteMinor-planned,plannedMarginPercent:planned===null?null:Math.round(1000*(quoteMinor-planned)/quoteMinor)/10,actualCostMinor:actual,quoteLessRecordedCostsMinor:actual===null?null:quoteMinor-actual};
}
