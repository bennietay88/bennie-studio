import test from "node:test";
import assert from "node:assert/strict";
import { buildPlatformTrafficReport } from "../server/platformTrafficReport.ts";
test("traffic daily aggregation preserves unique visitors, source ranking and real routes", () => {
  const at = "2026-12-02T01:00:00Z";
  const previous = "2026-12-01T01:00:00Z";
  const data = { pageViews: [
    {visitor_id:"a",page_path:"/",created_at:at,referrer:"https://www.example.com"},
    {visitor_id:"a",page_path:"/",created_at:at},
    {visitor_id:"b",page_path:"/pricing",created_at:previous},
    {visitor_id:"fake",page_path:"/w/:id",created_at:at},
  ], trackingEvents:[{event_type:"cta_click",created_at:at},{event_type:"view",created_at:at}],
  profiles:[{id:"p",created_at:previous}], businesses:[], leads:[] };
  const result=buildPlatformTrafficReport(data,2,new Date(at));
  assert.deepEqual(result.trend,[{date:"2026-12-01",views:1,uniques:1,clicks:0,registrations:1},{date:"2026-12-02",views:2,uniques:1,clicks:1,registrations:0}]);
  assert.deepEqual(result.topPages,[{path:"/",count:2},{path:"/pricing",count:1}]);
  assert.equal(result.aggregate.totalViews,3);
  assert.equal(result.aggregate.uniqueVisitors,2);
  assert.equal(result.sources[0].source,"Direct / unknown");
  assert.equal(result.recentEvents.length,2);
});
test("large reporting windows retain zero-filled days without inflating counts", () => {
  const at="2026-12-02T00:00:00Z";
  const rows=Array.from({length:25000},(_,i)=>({visitor_id:"v"+(i%500),page_path:"/",created_at:at}));
  const result=buildPlatformTrafficReport({pageViews:rows,trackingEvents:[],profiles:[],businesses:[],leads:[]},90,new Date(at));
  assert.equal(result.trend.length,90); assert.equal(result.trend[0].views,0);
  assert.equal(result.trend.at(-1)?.views,25000); assert.equal(result.trend.at(-1)?.uniques,500);
});
