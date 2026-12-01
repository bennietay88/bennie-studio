import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerCustomerApprovalRoutes } from "../server/customerApprovalRoutes.js";

const api = readFileSync("api/index.ts", "utf8");
const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";
const WEBSITE_ID = "20000000-0000-4000-8000-000000000002";
const PROJECT_ID = "30000000-0000-4000-8000-000000000003";
const APPROVAL_ID = "40000000-0000-4000-8000-000000000004";

function setup(options: { accessError?: string } = {}) {
  const routes = new Map<string, any[]>();
  const queries: any[] = [];
  const changeRows: any[] = [];
  const app = { post(path: string, ...handlers: any[]) { routes.set(`POST ${path}`, handlers); } };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table, filters: [], columns: "", operation: null, values: null };
      queries.push(query);
      query.select = (columns: string) => { query.columns = columns; return query; };
      query.eq = (field: string, value: unknown) => { query.filters.push([field, value]); return query; };
      query.order = () => query;
      query.limit = () => query;
      query.update = (values: any) => { query.operation = "update"; query.values = values; return query; };
      query.insert = (values: any) => { query.operation = "insert"; query.values = values; return query; };
      query.upsert = (values: any[]) => { query.operation = "upsert"; query.values = values; changeRows.push(...values); return query; };
      query.maybeSingle = async () => table === "customer_approvals"
        ? { data: { id: APPROVAL_ID, business_id: BUSINESS_ID, project_id: PROJECT_ID, website_id: WEBSITE_ID, status: "pending" }, error: null }
        : { data: { lifecycle_stage: "customer_review" }, error: null };
      query.single = async () => ({ data: { id: APPROVAL_ID, ...query.values }, error: null });
      query.then = (resolve: (value: any) => unknown, reject: (error: any) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve, reject);
      return query;
    },
  };
  registerCustomerApprovalRoutes({
    app: app as any,
    authenticate: "authenticated",
    uuidSchema: z.string().uuid(),
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    assertBusinessRoleAccess: async () => { if (options.accessError) throw new Error(options.accessError); },
    supabaseAdmin,
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    publicAppUrl: () => "https://studio.example.test",
    canTransitionLifecycle: () => true,
    salesRecordId: (value: string) => `stable:${value}`,
  });
  return { routes, queries, changeRows };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

test("approval routes are registered in the API composition root", () => {
  assert.match(api, /registerCustomerApprovalRoutes\(/);
  assert.match(api, /customerApprovalRoutes\.js/);
  const state = setup();
  assert.equal(state.routes.get("POST /api/admin/businesses/:businessId/approval-request")?.[0], "authenticated");
  assert.equal(state.routes.get("POST /api/customer/approvals/:approvalId/respond")?.[0], "authenticated");
});

test("foreign customer cannot read approval content or mutate lifecycle", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const { out, res } = response();
  await state.routes.get("POST /api/customer/approvals/:approvalId/respond")!.at(-1)(
    { user: { id: "foreign-user" }, params: { approvalId: APPROVAL_ID }, body: { status: "approved" } },
    res,
  );
  assert.equal(out.statusCode, 403);
  assert.equal(state.queries.length, 1);
  assert.equal(state.queries[0].table, "customer_approvals");
  assert.equal(state.queries[0].columns, "id,business_id,project_id,website_id,status");
  assert.equal(state.queries[0].operation, null);
  assert.deepEqual(state.changeRows, []);
});

test("approval requests deny non-delivery roles before customer record reads", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const { out, res } = response();
  await state.routes.get("POST /api/admin/businesses/:businessId/approval-request")!.at(-1)(
    { user: { id: "customer-user" }, params: { businessId: BUSINESS_ID }, body: {} },
    res,
  );
  assert.equal(out.statusCode, 403);
  assert.deepEqual(state.queries, []);
});

test("customer change requests become stable launch-blocker rows", async () => {
  const state = setup();
  const { out, res } = response();
  await state.routes.get("POST /api/customer/approvals/:approvalId/respond")!.at(-1)(
    {
      user: { id: "customer-user" },
      params: { approvalId: APPROVAL_ID },
      body: { status: "changes_requested", items: [
        { page: "Home", section: "Hero", request: "Update the heading." },
        { page: "Contact", section: "Form", request: "Add a phone field." },
      ] },
    },
    res,
  );
  assert.equal(out.statusCode, 200);
  assert.equal(state.queries[0].columns, "id,business_id,project_id,website_id,status");
  assert.equal(state.changeRows.length, 2);
  assert.deepEqual(state.changeRows.map((row) => row.id), [
    `stable:approval-change:${APPROVAL_ID}:0`,
    `stable:approval-change:${APPROVAL_ID}:1`,
  ]);
  assert.ok(state.changeRows.every((row) => row.priority === "launch_blocker" && row.consumes_allowance === false));
  assert.equal(state.queries.find((query) => query.table === "projects")?.values.status, "changes_requested");
  assert.equal(state.queries.find((query) => query.table === "businesses" && query.operation === "update")?.values.lifecycle_stage, "design_build");
});
