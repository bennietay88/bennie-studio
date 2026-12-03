import test from "node:test";
import assert from "node:assert/strict";
import { createPlatformTrafficHandler, platformTrafficSqlEnabled } from "../server/platformTrafficRoutes.ts";

function response() {
 const state: any = { status: 200, headers: {} };
 return {state,res:{setHeader(k:string,v:string){state.headers[k]=v;return this;},status(n:number){state.status=n;return this;},json(v:any){state.body=v;return this;}} as any};
}
const payload={success:true,aggregate:{totalViews:1},topPages:[],trend:[],referrers:[],recentEvents:[]};
test("traffic SQL is enabled unless explicitly rolled back",()=>{
 assert.equal(platformTrafficSqlEnabled("true"),true);
 assert.equal(platformTrafficSqlEnabled(""),true);
 assert.equal(platformTrafficSqlEnabled("false"),false);
});
test("SQL path is one RPC and clamps reporting range",async()=>{
 const old=process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION;process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION="true";
 try{
  let calls=0;
  const db={rpc:async(name:string,args:any)=>{calls++;assert.equal(name,"get_platform_traffic_report");assert.equal(args.p_days,90);return {data:payload,error:null};},from(){throw Error("unexpected raw query");}};
  const {state,res}=response();
  await createPlatformTrafficHandler(db,()=>"unavailable")({query:{days:"999"}} as any,res);
  assert.equal(calls,1);assert.equal(state.status,200);assert.equal(state.headers["Cache-Control"],"private, no-store");assert.deepEqual(state.body.sources,[]);
 } finally {if(old===undefined)delete process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION;else process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION=old;}
});
test("report source error fails closed rather than returning false zero totals",async(t)=>{
 const log=t.mock.method(console,"error",()=>{});
 const old=process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION;process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION="true";
 try{
  const db={rpc:async()=>({data:null,error:{code:"42501"}}),from(){throw Error("unexpected fallback");}};
  const {state,res}=response();await createPlatformTrafficHandler(db,()=>"unavailable")({query:{}} as any,res);
  assert.equal(state.status,500);assert.deepEqual(state.body,{error:"unavailable"});
  assert.equal(log.mock.callCount(),1);assert.deepEqual(log.mock.calls[0].arguments,["Traffic metrics error:",{code:"42501"}]);
 }finally {if(old===undefined)delete process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION;else process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION=old;}
});
