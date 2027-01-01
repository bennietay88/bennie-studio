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

test("manual follow-up scheduling reports atomic RPC failures without claiming success",async()=>{
  let handler:any,rpcCalls=0;
  registerSalesTaskRoutes({
    app:{post(_p:string,...handlers:any[]){handler=handlers.at(-1);},patch(){} } as any,
    authenticate:()=>undefined,
    supabaseAdmin:{async rpc(name:string){rpcCalls++;assert.equal(name,"schedule_prospect_manual_followup");return {data:null,error:{message:"database unavailable"}};}},
    getProfileForUser:async()=>({role:"super_admin",status:"active"}),
    validateBody:(schema:any)=>schema.parse({dueAt:"2026-12-26T00:00:00.000Z",note:"Call"}),
    uuidSchema:z.string().uuid(),
  });
  const response:any={statusCode:200,status(code:number){this.statusCode=code;return this;},json(body:any){this.body=body;return this;}};
  await handler({params:{prospectId:"20000000-0000-4000-8000-000000000001"},user:{id:"20000000-0000-4000-8000-000000000002"}},response);
  assert.equal(rpcCalls,1);
  assert.equal(response.statusCode,503);
  assert.match(response.body.error,/No changes were confirmed/);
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


test("sales task owners can claim an unassigned task without overwriting metadata", async () => {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const original = {
    id: "20000000-0000-4000-8000-000000000010",
    task_type: "reply_reconciliation",
    status: "open",
    updated_at: "2027-01-01T10:00:00.000Z",
    metadata: { source: "reply_matcher", requiresOperatorReview: true },
  };
  let updatePayload: any = null;
  let reads = 0;
  const readQuery = {
    select() { return this; },
    eq() { return this; },
    async maybeSingle() { return { data: original, error: null }; },
  };
  const writeQuery = {
    update(value: any) { updatePayload = value; return this; },
    eq() { return this; },
    select() { return this; },
    async maybeSingle() { return { data: { ...original, ...updatePayload }, error: null }; },
  };
  registerSalesTaskRoutes({
    app: {
      post() {},
      patch(_path: string, ...handlers: any[]) { handler = handlers.at(-1); },
    } as any,
    authenticate: () => undefined,
    supabaseAdmin: {
      from(table: string) {
        assert.equal(table, "sales_tasks");
        reads++;
        return reads === 1 ? readQuery : writeQuery;
      },
    },
    getProfileForUser: async () => ({ role: "super_admin", status: "active" }),
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    uuidSchema: z.string().uuid(),
  });
  const response: any = {
    statusCode: 200,
    status(code: number) { this.statusCode = code; return this; },
    json(body: any) { this.body = body; return this; },
  };
  await handler!({
    params: { taskId: original.id },
    user: { id: "20000000-0000-4000-8000-000000000020" },
    body: { claimToMe: true, expectedUpdatedAt: original.updated_at },
  }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(updatePayload.metadata.source, "reply_matcher");
  assert.equal(updatePayload.metadata.requiresOperatorReview, true);
  assert.equal(updatePayload.metadata.assignedToId, "20000000-0000-4000-8000-000000000020");
  assert.equal(updatePayload.metadata.assignedById, "20000000-0000-4000-8000-000000000020");
});

test("sales task claim cannot steal a task already claimed by another operator", async () => {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const original = {
    id: "20000000-0000-4000-8000-000000000011",
    task_type: "reply",
    status: "open",
    updated_at: "2027-01-01T10:00:00.000Z",
    metadata: { assignedToId: "20000000-0000-4000-8000-000000000030" },
  };
  let writes = 0;
  const readQuery = {
    select() { return this; },
    eq() { return this; },
    async maybeSingle() { return { data: original, error: null }; },
  };
  registerSalesTaskRoutes({
    app: {
      post() {},
      patch(_path: string, ...handlers: any[]) { handler = handlers.at(-1); },
    } as any,
    authenticate: () => undefined,
    supabaseAdmin: {
      from() {
        return {
          ...readQuery,
          update() { writes++; return this; },
        };
      },
    },
    getProfileForUser: async () => ({ role: "super_admin", status: "active" }),
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    uuidSchema: z.string().uuid(),
  });
  const response: any = {
    statusCode: 200,
    status(code: number) { this.statusCode = code; return this; },
    json(body: any) { this.body = body; return this; },
  };
  await handler!({
    params: { taskId: original.id },
    user: { id: "20000000-0000-4000-8000-000000000020" },
    body: { claimToMe: true, expectedUpdatedAt: original.updated_at },
  }, response);
  assert.equal(response.statusCode, 409);
  assert.equal(response.body.error, "This task is already claimed by another operator.");
  assert.equal(writes, 0);
});
