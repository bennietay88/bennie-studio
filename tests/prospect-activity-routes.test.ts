import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { registerProspectActivityRoutes } from "../server/prospectActivityRoutes.js";

test("prospect CRM field updates use an atomic RPC and carry actor and revision",async()=>{
  let handler:any, rpcCall:any;
  registerProspectActivityRoutes({
    app:{patch(_path:string,...handlers:any[]){handler=handlers.at(-1);}} as any,
    authenticate:()=>undefined,
    supabaseAdmin:{async rpc(name:string,args:any){rpcCall={name,args};return {data:{success:true,prospect:{id:args.p_prospect_id,outreach_status:"contacted"}},error:null};}},
    getProfileForUser:async()=>({role:"super_admin",status:"active"}),
    validateBody:(schema:any,_req:any,_res:any)=>schema.parse({outreach_status:"contacted",expectedUpdatedAt:"2026-12-25T00:00:00.000Z"}),
    uuidSchema:z.string().uuid(),
  });
  const response:any={statusCode:200,status(code:number){this.statusCode=code;return this;},json(body:any){this.body=body;return this;}};
  await handler({params:{prospectId:"20000000-0000-4000-8000-000000000001"},user:{id:"20000000-0000-4000-8000-000000000002"}},response);
  assert.equal(response.statusCode,200);
  assert.equal(rpcCall.name,"update_prospect_crm_fields");
  assert.equal(rpcCall.args.p_actor_id,"20000000-0000-4000-8000-000000000002");
  assert.equal(rpcCall.args.p_expected_updated_at,"2026-12-25T00:00:00.000Z");
  assert.deepEqual(rpcCall.args.p_patch,{outreach_status:"contacted"});
});

test("invalid prospect IDs are rejected before DB access",async()=>{
  let handler:any,dbCalls=0;
  registerProspectActivityRoutes({
    app:{patch(_path:string,...handlers:any[]){handler=handlers.at(-1);}} as any,
    authenticate:()=>undefined,
    supabaseAdmin:{async rpc(){dbCalls++;}},
    getProfileForUser:async()=>({role:"super_admin",status:"active"}),
    validateBody:()=>({outreach_status:"contacted"}),
    uuidSchema:z.string().uuid(),
  });
  const response:any={statusCode:200,status(code:number){this.statusCode=code;return this;},json(body:any){this.body=body;return this;}};
  await handler({params:{prospectId:"not-a-uuid"},user:{id:"actor"}},response);
  assert.equal(response.statusCode,400);
  assert.equal(dbCalls,0);
});


test("prospect CRM field updates reject stale revisions without claiming a write",async()=>{
  let handler:any;
  registerProspectActivityRoutes({
    app:{patch(_path:string,...handlers:any[]){handler=handlers.at(-1);}} as any,
    authenticate:()=>undefined,
    supabaseAdmin:{async rpc(){return {data:null,error:{message:"PROSPECT_CHANGED_REFRESH"}};}},
    getProfileForUser:async()=>({role:"super_admin",status:"active"}),
    validateBody:(schema:any)=>schema.parse({outreach_status:"contacted",expectedUpdatedAt:"2026-12-25T00:00:00.000Z"}),
    uuidSchema:z.string().uuid(),
  });
  const response:any={statusCode:200,status(code:number){this.statusCode=code;return this;},json(body:any){this.body=body;return this;}};
  await handler({params:{prospectId:"20000000-0000-4000-8000-000000000001"},user:{id:"20000000-0000-4000-8000-000000000002"}},response);
  assert.equal(response.statusCode,409);
  assert.match(response.body.error,/Refresh before editing/);
});
