import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerAdminLeadMutationRoutes, registerAdminLeadReadRoutes } from "../server/adminLeadOperationsRoutes.js";

function setup(canManageLeadInbox = false, customDb: any = null) {
  const routes = new Map<string, any[]>();
  let databaseCalls = 0;
  const app = {
    get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, handlers); },
    patch(path: string, ...handlers: any[]) { routes.set(`PATCH ${path}`, handlers); },
    delete(path: string, ...handlers: any[]) { routes.set(`DELETE ${path}`, handlers); },
  };
  const supabaseAdmin = customDb || { from() { databaseCalls += 1; throw new Error("database should not be read before authorization"); } };
  const deps = {
    app: app as any,
    authenticate: (_req: any, _res: any, next: () => void) => next(),
    rateLimit: () => (_req: any, _res: any, next: () => void) => next(),
    getClientIp: () => "127.0.0.1",
    getProfileForUser: async () => ({ role: "staff" }),
    canManageLeadInbox: () => canManageLeadInbox,
    supabaseAdmin,
    UUID_SCHEMA: z.string().uuid(),
    validateBody: (schema: any, req: any, res: any) => {
      const result = schema.safeParse(req.body);
      if (!result.success) { res.status(400).json({ error: "Invalid body" }); return null; }
      return result.data;
    },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
  };
  registerAdminLeadReadRoutes(deps);
  registerAdminLeadMutationRoutes(deps);
  return { routes, get databaseCalls() { return databaseCalls; } };
}

class MemoryQuery {
  filters: Array<(row: any) => boolean> = [];
  operation = "select";
  values: any = null;
  constructor(private table: string, private tables: Record<string, any[]>) {}
  select(_columns = "*") { return this; }
  update(values: any) { this.operation = "update"; this.values = values; return this; }
  insert(values: any) { this.operation = "insert"; this.values = values; return this; }
  private readValue(row: any, key: string) {
    const parts = key.split("->");
    let value = row[parts.shift() || ""];
    for (const part of parts) {
      const text = part.startsWith(">");
      const property = text ? part.slice(1) : part;
      value = value == null ? null : value[property];
      if (text && value != null) value = String(value);
    }
    return value;
  }
  eq(key: string, expected: any) { this.filters.push(row => this.readValue(row, key) === expected); return this; }
  is(key: string, expected: any) { this.filters.push(row => (this.readValue(row, key) ?? null) === expected); return this; }
  in(key: string, values: any[]) { this.filters.push(row => values.includes(row[key])); return this; }
  async execute(single = false) {
    const rows = this.tables[this.table] ||= [];
    const selected = rows.filter(row => this.filters.every(filter => filter(row)));
    if (this.operation === "update") selected.forEach(row => Object.assign(row, structuredClone(this.values)));
    if (this.operation === "insert") rows.push(structuredClone(this.values));
    const data = this.operation === "insert" ? [this.values] : selected;
    return { data: single ? data[0] || null : data, error: null };
  }
  maybeSingle() { return this.execute(true); }
  then(resolve: any, reject: any) { return this.execute(false).then(resolve, reject); }
}

function memorySupabase(seed: Record<string, any[]>) {
  const tables = structuredClone(seed);
  return {
    tables,
    from(table: string) { return new MemoryQuery(table, tables); },
  };
}

async function invoke(handlers: any[], req: any) {
  let status = 200;
  let payload: any;
  const res = {
    setHeader(_name:string,_value:string) { return this; },
    status(code: number) { status = code; return this; },
    json(value: any) { payload = value; return this; },
  };
  await handlers.at(-1)(req, res);
  return { status, payload };
}

test("admin lead operations keep the existing protected route registrations", () => {
  const { routes } = setup();
  for (const key of [
    "GET /api/admin/leads",
    "GET /api/admin/leads/:leadId/review",
    "GET /api/admin/appointments",
    "PATCH /api/admin/leads/:leadId/status",
    "PATCH /api/admin/leads/:leadId/archive",
  ]) assert.equal(routes.get(key)?.length, 3, `${key} retains authentication and rate limiting`);
});

test("platform lead archive closes the enquiry, stops pending work and retains provider audit events", async () => {
  const leadId = "10000000-0000-4000-8000-000000000010";
  const db = memorySupabase({
    leads: [{ id: leadId, business_id: null, status: "new", raw_fields: { leadType: "free_website_preview" } }],
    outreach_enrollments: [{ id: "enroll-1", lead_id: leadId, status: "active" }],
    sales_messages: [{ id: "message-1", lead_id: leadId, direction: "outbound", status: "queued" }],
    sales_tasks: [{ id: "task-1", lead_id: leadId, status: "open" }],
    sales_email_provider_events: [{ id: "event-1", lead_id: leadId, message_id: "message-1", event_type: "email.sent" }],
  });
  const context = setup(true, db);
  const result = await invoke(context.routes.get("PATCH /api/admin/leads/:leadId/archive")!, {
    user: { id: "admin-1" }, params: { leadId }, body: { reason: "Duplicate enquiry" },
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.payload, { success: true, archived: true, cleanupPending: false });
  assert.equal(db.tables.leads[0].status, "closed");
  assert.equal(db.tables.leads[0].next_follow_up_at, null);
  assert.equal(db.tables.leads[0].raw_fields.adminArchive.archivedBy, "admin-1");
  assert.equal(db.tables.leads[0].raw_fields.adminArchive.reason, "Duplicate enquiry");
  assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
  assert.equal(db.tables.sales_messages[0].status, "cancelled");
  assert.equal(db.tables.sales_tasks[0].status, "dismissed");
  assert.equal(db.tables.sales_email_provider_events.length, 1);
  assert.equal(db.tables.sales_email_provider_events[0].lead_id, leadId);
  assert.equal(db.tables.sales_email_provider_events[0].message_id, "message-1");
});

test("local admin workspace can still update a tenant-owned lead status", async () => {
  const leadId = "10000000-0000-4000-8000-000000000012";
  const db = memorySupabase({
    leads: [{ id: leadId, business_id: "20000000-0000-4000-8000-000000000001",
      status: "new", raw_fields: {} }],
    outreach_enrollments: [], sales_messages: [], sales_tasks: [], sales_email_provider_events: [],
  });
  const context = setup(true, db);
  const result = await invoke(context.routes.get("PATCH /api/admin/leads/:leadId/status")!, {
    user: { id: "admin-1" }, params: { leadId }, body: { status: "contacted" },
  });
  assert.equal(result.status, 200);
  assert.equal(result.payload.lead.status, "contacted");
  assert.equal(db.tables.leads[0].status, "contacted");
});

test("archived platform enquiries cannot be reopened through the shared status route", async () => {
  const leadId = "10000000-0000-4000-8000-000000000013";
  const db = memorySupabase({
    leads: [{ id: leadId, business_id: null, status: "closed",
      raw_fields: { adminArchive: { archivedAt: "2026-12-27T10:00:00.000Z", archivedBy: "admin-1" } } }],
    outreach_enrollments: [], sales_messages: [], sales_tasks: [], sales_email_provider_events: [],
  });
  const context = setup(true, db);
  const result = await invoke(context.routes.get("PATCH /api/admin/leads/:leadId/status")!, {
    user: { id: "admin-1" }, params: { leadId }, body: { status: "new" },
  });
  assert.equal(result.status, 404);
  assert.equal(db.tables.leads[0].status, "closed");
});

test("platform inbox refuses to archive a tenant-owned lead", async () => {
  const leadId = "10000000-0000-4000-8000-000000000011";
  const db = memorySupabase({
    leads: [{ id: leadId, business_id: "20000000-0000-4000-8000-000000000001", status: "new", raw_fields: {} }],
    outreach_enrollments: [], sales_messages: [], sales_tasks: [], sales_email_provider_events: [],
  });
  const context = setup(true, db);
  const result = await invoke(context.routes.get("PATCH /api/admin/leads/:leadId/archive")!, {
    user: { id: "admin-1" }, params: { leadId }, body: { reason: "Not a platform enquiry" },
  });
  assert.equal(result.status, 404);
  assert.equal(db.tables.leads[0].status, "new");
  assert.equal(db.tables.sales_email_provider_events.length, 0);
});

test("platform sales inbox is scoped to platform-owned leads and uses archive rather than physical deletion", () => {
  const routes = readFileSync("server/adminLeadOperationsRoutes.ts", "utf8");
  assert.match(routes, /\.is\("business_id", null\)/);
  assert.match(routes, /\.is\("raw_fields->adminArchive->>archivedAt", null\)/);
  assert.match(routes, /\/api\/admin\/leads\/:leadId\/archive/);
  assert.doesNotMatch(routes, /app\.delete\(\s*"\/api\/admin\/leads/);
});

test("API composition root registers both lead operation groups", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerAdminLeadReadRoutes\(\{/);
  assert.match(api, /registerAdminLeadMutationRoutes\(\{/);
});

test("lead inbox and status mutations deny non-sales users before database access", async () => {
  const context = setup();
  const leadList = await invoke(context.routes.get("GET /api/admin/leads")!, {
    user: { id: "staff-1" }, query: {},
  });
  const statusUpdate = await invoke(context.routes.get("PATCH /api/admin/leads/:leadId/status")!, {
    user: { id: "staff-1" }, params: { leadId: "10000000-0000-4000-8000-000000000001" },
    body: { status: "contacted" },
  });
  assert.equal(leadList.status, 403);
  assert.equal(statusUpdate.status, 403);
  assert.equal(context.databaseCalls, 0);
});

test("review detail denies non-sales access before reading linked records", async()=>{
 const context=setup();
 const result=await invoke(context.routes.get("GET /api/admin/leads/:leadId/review")!,{user:{id:"staff-1"},params:{leadId:"10000000-0000-4000-8000-000000000001"}});
 assert.equal(result.status,403);assert.equal(context.databaseCalls,0);
});
