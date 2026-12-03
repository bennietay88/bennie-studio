import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerAdminTerminationExportRoutes } from "../server/adminTerminationExportRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";

function setup(options: { leadCount?: number; business?: any; tableError?: string } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const registrations: any[] = [];
  const queries: Array<{ table: string; filters: Array<[string, unknown]>; ranges: Array<[number, number]>; orders: string[]; inserting?: any }> = [];
  const business = options.business === undefined
    ? { id: businessId, name: "Client Studio", owner_id: "20000000-0000-4000-8000-000000000002" }
    : options.business;
  const rows: Record<string, any[]> = {
    profiles: [{ id: business?.owner_id, business_id: businessId, role: "owner" }, { id: "30000000-0000-4000-8000-000000000003", business_id: businessId, role: "staff" }],
    websites: [{ id: "site-1", slug: "home", status: "published", pages: [] }],
    leads: Array.from({ length: options.leadCount ?? 1 }, (_, i) => ({ id: `lead-${i + 1}`, business_id: businessId })),
  };
  const app = {
    post(path: string, ...middleware: any[]) {
      assert.equal(path, "/api/admin/businesses/:businessId/termination-export");
      registrations.push(middleware.slice(0, 2));
      handler = middleware.at(-1);
    },
  };
  const supabaseAdmin = {
    from(table: string) {
      const query = { table, filters: [] as Array<[string, unknown]>, ranges: [] as Array<[number, number]>, orders: [] as string[], inserting: undefined as any };
      queries.push(query);
      const builder: any = {
        select() { return builder; },
        eq(column: string, value: unknown) { query.filters.push([column, value]); return builder; },
        order(column: string) { query.orders.push(column); return builder; },
        range(start: number, end: number) { query.ranges.push([start, end]); return builder; },
        maybeSingle: async () => ({ data: table === "businesses" ? business : rows[table]?.[0] || null, error: null }),
        insert(value: any) { query.inserting = value; return builder; },
        then(resolve: (value: any) => unknown, reject: (error: unknown) => unknown) {
          if (query.inserting) return Promise.resolve({ error: null }).then(resolve, reject);
          const range = query.ranges.at(-1);
          const data = rows[table] || [];
          const result = options.tableError === table
            ? { data: null, error: { message: "mock read failed" } }
            : { data: range ? data.slice(range[0], range[1] + 1) : data, error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return builder;
    },
    auth: { admin: { getUserById: async () => ({ data: { user: { id: business?.owner_id, email: "owner@example.com" } }, error: null }) } },
  };
  registerAdminTerminationExportRoutes({
    app,
    authenticate: "authenticated",
    superAdminOnly: "super-admin",
    uuidSchema: { safeParse: (value: string) => ({ success: value === businessId }) },
    supabaseAdmin,
    sanitizeFileName: (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    buildWebsiteHtmlSnapshot: (website) => `<!doctype html><title>${website.slug}</title>`,
    safeErrorMessage: (error) => error.message,
  });
  assert.ok(handler);
  assert.deepEqual(registrations, [["authenticated", "super-admin"]]);
  return { handler: handler!, queries };
}

async function invoke(handler: (req: any, res: any) => Promise<any>, requestedBusinessId = businessId) {
  const response: { statusCode: number; body?: any; headers: Record<string, string>; sent?: string } = { statusCode: 200, headers: {} };
  const res = {
    setHeader(name: string, value: string) { response.headers[name] = value; return this; },
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
    send(body: string) { response.sent = body; return this; },
  };
  await handler({ params: { businessId: requestedBusinessId }, user: { id: "admin-1", email: "admin@example.com" } }, res);
  return response;
}

test("termination export paginates all tenant rows beyond Supabase's default cap", async () => {
  const { handler, queries } = setup({ leadCount: 1001 });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["Content-Type"], "application/json; charset=utf-8");
  const exportPackage = JSON.parse(response.sent || "{}");
  assert.equal(exportPackage.data.leads.length, 1001);
  assert.equal(exportPackage.data.leads.at(-1).id, "lead-1001");
  assert.equal(exportPackage.profiles.businessProfiles.length, 2);
  assert.equal(exportPackage.websiteSnapshots[0].fileName, "client-studio-home.html");

  const leadRanges = queries.filter((query) => query.table === "leads").flatMap((query) => query.ranges);
  assert.deepEqual(leadRanges, [[0, 999], [1000, 1999]]);
  for (const query of queries.filter((query) => query.table !== "businesses" && !query.inserting && !(query.table === "profiles" && !query.filters.some(([column]) => column === "business_id")))) {
    assert.ok(query.filters.some(([column, value]) => column === "business_id" && value === businessId), `${query.table} is tenant scoped`);
    if (query.ranges.length) {
      const orderColumn = query.table === "appointment_settings" ? "business_id" : "id";
      assert.ok(query.orders.includes(orderColumn), `${query.table} has stable pagination order`);
    }
  }
});

test("termination export rejects invalid IDs before reading tenant data", async () => {
  const { handler, queries } = setup();
  const response = await invoke(handler, "invalid");
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { error: "Invalid business ID" });
  assert.deepEqual(queries, []);
});

test("termination export reports a missing business without reading tenant data", async () => {
  const { handler, queries } = setup({ business: null });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { error: "Business not found" });
  assert.equal(queries.length, 1);
  assert.equal(queries[0].table, "businesses");
});

test("termination export reports partial table failures in its read warnings", async (t) => {
  const log = t.mock.method(console, "warn", () => {});
  const { handler } = setup({ tableError: "leads" });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 200);
  const exportPackage = JSON.parse(response.sent || "{}");
  assert.deepEqual(exportPackage.data.leads, []);
  assert.equal(exportPackage.readWarnings.leads, "mock read failed");
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["[Termination Export] Skipping leads: mock read failed"]);
});

test("termination export route is registered by the API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerAdminTerminationExportRoutes\(/);
});
