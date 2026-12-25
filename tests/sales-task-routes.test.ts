import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerSalesTaskRoutes } from "../server/salesTaskRoutes.js";

test("manual follow-up and task update endpoints reject non-sales users before writes", async () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const authenticate = () => undefined;
  registerSalesTaskRoutes({
    app: {
      post: (path: string, ...handlers: any[]) => registered.push({ method: "post", path, handlers }),
      patch: (path: string, ...handlers: any[]) => registered.push({ method: "patch", path, handlers }),
    } as any,
    authenticate,
    supabaseAdmin: { from: () => { throw new Error("database write must not run for unauthorized users"); } },
    getProfileForUser: async () => ({ role: "customer" }),
    validateBody: (schema: any) => schema.shape.status ? { status: "completed" } : { dueAt: null, note: null },
    uuidSchema: z.string().uuid(),
  });

  assert.deepEqual(registered.map(({ method, path }) => `${method.toUpperCase()} ${path}`), [
    "POST /api/admin/prospects/:prospectId/follow-up",
    "PATCH /api/admin/sales-tasks/:taskId",
  ]);
  for (const route of registered) {
    assert.equal(route.handlers[0], authenticate);
    const response: { statusCode?: number } = {};
    const res = {
      status(statusCode: number) { response.statusCode = statusCode; return this; },
      json() { return this; },
    };
    const params = route.method === "patch"
      ? { taskId: "20000000-0000-4000-8000-000000000001" }
      : { prospectId: "20000000-0000-4000-8000-000000000001" };
    await route.handlers.at(-1)({ user: { id: "customer-user" }, params }, res);
    assert.equal(response.statusCode, 403);
  }
});

test("sales task routes map disabled profile lookup to 403 before CRM reads", async () => {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  let databaseReads = 0;
  registerSalesTaskRoutes({
    app: {
      post: () => undefined,
      patch(path: string, ...handlers: any[]) { if (path === "/api/admin/sales-tasks/:taskId") handler = handlers.at(-1); },
    } as any,
    authenticate: () => undefined,
    supabaseAdmin: { from() { databaseReads++; throw new Error("unexpected CRM read"); } },
    getProfileForUser: async () => { throw new Error("ACCOUNT_DISABLED"); },
    validateBody: () => ({ status: "completed" }),
    uuidSchema: z.string().uuid(),
  });
  const response: { status?: number; body?: unknown } = {};
  const res = { status(code: number) { response.status = code; return this; }, json(body: unknown) { response.body = body; return this; } };
  await handler!({ user: { id: "disabled-user" }, params: { taskId: "20000000-0000-4000-8000-000000000001" } }, res);
  assert.equal(response.status, 403);
  assert.deepEqual(response.body, { error: "Account access is disabled" });
  assert.equal(databaseReads, 0);
});

test("manual follow-up scheduling checks errors while dismissing prior tasks", async()=>{
  const calls:string[]=[];
  const result:any={statusCode:200,json(body:any){this.body=body;return this;},status(code:number){this.statusCode=code;return this;}};
  const chain:any={select(){return chain;},eq(){return chain;},maybeSingle:async()=>({data:{id:"20000000-0000-4000-8000-000000000001",name:"Prospect",outreach_exhausted_at:null},error:null}),update(){return chain;},upsert(){return chain;},single:async()=>({data:{id:"task"},error:null})};
  const db={from(table:string){calls.push(table);return {...chain,update(){return {eq(){return {eq:async()=>({error:{message:"dismissal failed"}})}}}}};}};
  let route:any;
  registerSalesTaskRoutes({
    app:{post(_p:string,...handlers:any[]){route=handlers.at(-1);},patch(){} } as any,
    authenticate:()=>undefined,supabaseAdmin:db,getProfileForUser:async()=>({role:"super_admin"}),
    validateBody:()=>({dueAt:"2026-12-26T00:00:00.000Z",note:"Call"}),uuidSchema:z.string().uuid(),
  });
  await route({params:{prospectId:"20000000-0000-4000-8000-000000000001"},user:{id:"actor"}},result);
  assert.equal(result.statusCode,503);
  assert.equal(calls.includes("sales_tasks"),true);
});

test("manual follow-up scheduling uses one atomic database operation",async()=>{
  let handler:any,rpcCall:any;
  registerSalesTaskRoutes({
    app:{post(_path:string,...handlers:any[]){handler=handlers.at(-1);},patch(){} } as any,
    authenticate:()=>undefined,
    supabaseAdmin:{async rpc(name:string,args:any){rpcCall={name,args};return {data:{prospect:{id:args.p_prospect_id},task:{id:args.p_task_id}},error:null};}},
    getProfileForUser:async()=>({role:"super_admin",status:"active"}),
    validateBody:(schema:any,req:any,res:any)=>schema.parse({dueAt:"2026-12-26T09:00:00.000Z",note:"Call back"}),
    uuidSchema:z.string().uuid(),
  });
  const response:any={statusCode:200,status(code:number){this.statusCode=code;return this;},json(body:any){this.body=body;return this;}};
  await handler({params:{prospectId:"20000000-0000-4000-8000-000000000001"},user:{id:"20000000-0000-4000-8000-000000000002"}},response);
  assert.equal(response.statusCode,200);
  assert.equal(rpcCall.name,"schedule_prospect_manual_followup");
  assert.equal(rpcCall.args.p_actor_id,"20000000-0000-4000-8000-000000000002");
  assert.equal(rpcCall.args.p_due_at,"2026-12-26T09:00:00.000Z");
  assert.equal(rpcCall.args.p_note,"Call back");
});

