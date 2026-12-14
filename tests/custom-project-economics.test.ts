import test from "node:test";
import assert from "node:assert/strict";
import {parseProjectCosts,projectCostSummary} from "../src/lib/customProjectEconomics";
const sample={planned_minutes:1200,actual_minutes:600,hourly_cost_minor:8000,planned_direct_minor:40000,actual_direct_minor:20000,actual_costs_complete:false,evidence:"Owner reviewed time estimate and expense evidence."};
test("project contribution is based on quote and cost evidence, not reported revenue",()=>{
 const c=parseProjectCosts(sample)!;assert.ok(c);
 assert.deepEqual(projectCostSummary(580000,c),{plannedCostMinor:200000,plannedContributionMinor:380000,plannedMarginPercent:65.5,actualCostMinor:100000,quoteLessRecordedCostsMinor:480000});
 assert.equal(projectCostSummary(380000,{...c,planned_minutes:6000}).plannedContributionMinor,-460000);
});
test("unknown costs stay unknown and completion cannot omit actual data",()=>{
 const c=parseProjectCosts({...sample,actual_minutes:null,planned_direct_minor:null})!;
 assert.equal(projectCostSummary(580000,c).plannedCostMinor,null);
 assert.equal(projectCostSummary(580000,c).actualCostMinor,null);
 assert.equal(parseProjectCosts({...sample,actual_minutes:null,actual_costs_complete:true}),null);
 assert.equal(parseProjectCosts({...sample,actual_minutes:1.5}),null);
 assert.equal(parseProjectCosts({...sample,hourly_cost_minor:-1}),null);
 assert.equal(parseProjectCosts({...sample,actual_direct_minor:"100"}),null);
 assert.equal(parseProjectCosts({...sample,evidence:" "}),null);
 assert.equal(projectCostSummary(580000,null).plannedMarginPercent,null);
 const zero=parseProjectCosts({...sample,actual_minutes:0,actual_direct_minor:0,actual_costs_complete:true})!;
 assert.equal(projectCostSummary(580000,zero).actualCostMinor,0);
});
