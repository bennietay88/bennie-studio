import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { buildWebsiteHandoverTarGz, registerWebsiteHandoverExportRoutes } from "../server/websiteHandoverExportRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";

function setup(options: { accessError?: string; leadCount?: number } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const queries: Array<{ table: string; filters: Array<[string, unknown]>; projection?: string; range?: [number, number] }> = [];
  const updates: string[] = [];
  const rows: Record<string, any> = {
    businesses: { id: businessId, name: "Client <Studio>", subdomain: "client", handover_grace_until: "2026-12-01T00:00:00Z" },
    websites: [{ id: "site-1", slug: "home", status: "published", pages: [{ title: "Home", slug: "home", sections: [{ type: "hero", content: { headline: "Customer site" } }] }], theme: {}, seo: {} }],
    leads: options.leadCount === undefined
      ? [{ id: "lead-1", name: "Ada", email: "ada@example.com", raw_fields: { source: "site" } }]
      : Array.from({ length: options.leadCount }, (_, i) => ({ id: `lead-${i + 1}`, name: `Lead ${i + 1}`, email: `lead-${i + 1}@example.com` })),
    appointments: [{ id: "appointment-1", customer_name: "Ada", date: "2026-12-01", time: "10:00" }],
    posts: [{ id: "post-1", title: "News", slug: "news", content: "Studio news" }],
    products: [{ id: "product-1", name: "Service", slug: "service", description: "Client service" }],
  };
  const app = {
    get(path: string, auth: unknown, routeHandler: typeof handler) {
      assert.equal(path, "/api/account/website-export");
      assert.equal(auth, "authenticated");
      handler = routeHandler;
    },
  };
  const supabaseAdmin = {
    from(table: string) {
      const query = { table, filters: [] as Array<[string, unknown]>, projection: undefined as string | undefined, range: undefined as [number, number] | undefined };
      queries.push(query);
      let isUpdate = false;
      const builder: any = {
        select(projection: string) { query.projection = projection; return builder; },
        eq(column: string, value: unknown) { query.filters.push([column, value]); return builder; },
        order() { return builder; },
        range(start: number, end: number) { query.range = [start, end]; return builder; },
        single: async () => ({ data: rows[table], error: null }),
        update() { isUpdate = true; updates.push(table); return builder; },
        then(resolve: (value: any) => unknown, reject: (error: unknown) => unknown) {
          const value = query.range && Array.isArray(rows[table])
            ? rows[table].slice(query.range[0], query.range[1] + 1)
            : rows[table];
          const result = isUpdate ? { error: null } : { data: value, error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return builder;
    },
  };
  registerWebsiteHandoverExportRoutes({
    app,
    authenticate: "authenticated",
    getProfileForUser: async () => ({ business_id: businessId }),
    assertBusinessAdminAccess: async () => {
      if (options.accessError) throw new Error(options.accessError);
    },
    handleAccessError: (res, error) => res.status(error.message === "FORBIDDEN_BUSINESS_ACCESS" ? 403 : 404).json({ error: error.message }),
    supabaseAdmin,
    sanitizeFileName: (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  });
  assert.ok(handler);
  return { handler: handler!, queries, updates };
}

async function invoke(handler: (req: any, res: any) => Promise<any>) {
  const response: { statusCode: number; body?: any; headers: Record<string, string>; sent?: any } = {
    statusCode: 200,
    headers: {},
  };
  const res = {
    setHeader(name: string, value: string) { response.headers[name] = value; return this; },
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
    send(body: any) { response.sent = body; return this; },
  };
  await handler({ user: { id: "client-user" } }, res);
  return response;
}

function readTarGz(archive: Buffer) {
  const tar = gunzipSync(archive);
  const files = new Map<string, string>();
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const size = Number.parseInt(header.subarray(124, 136).toString("ascii").replace(/\0.*$/, "").trim(), 8);
    const contentStart = offset + 512;
    files.set(name, tar.subarray(contentStart, contentStart + size).toString("utf8"));
    offset = contentStart + Math.ceil(size / 512) * 512;
  }
  return files;
}

test("website handover denies unauthorized business access before any tenant data reads", async () => {
  const { handler, queries } = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "FORBIDDEN_BUSINESS_ACCESS" });
  assert.deepEqual(queries, []);
});

test("website handover export is tenant-scoped, gzipped, and includes its CRM and deployment manifest", async () => {
  const { handler, queries, updates } = setup();
  const response = await invoke(handler);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["Content-Type"], "application/gzip");
  assert.equal(response.headers["Content-Disposition"], 'attachment; filename="client-studio-website-handover.tar.gz"');
  assert.equal(response.headers["Cache-Control"], "private, no-store, max-age=0");
  assert.ok(Buffer.isBuffer(response.sent));
  assert.deepEqual(updates, ["businesses"]);

  for (const query of queries.filter((query) => query.table !== "businesses" || query.filters.some(([column]) => column === "business_id"))) {
    const tenantScope = query.filters.find(([column]) => column === "business_id" || column === "id");
    assert.deepEqual(tenantScope, [query.table === "businesses" ? "id" : "business_id", businessId]);
  }
  const websiteQuery = queries.find(({ table }) => table === "websites");
  assert.ok(websiteQuery?.filters.some(([column, value]) => column === "status" && value === "published"));
  assert.ok(queries.find(({ table }) => table === "posts")?.projection?.includes("slug,image_url"));
  assert.ok(queries.find(({ table }) => table === "products")?.projection?.includes("category,status,stock"));
  assert.ok(queries.every(({ projection }) => projection !== "*"));

  const files = readTarGz(response.sent);
  assert.match(files.get("index.html") || "", /Customer site/);
  assert.match(files.get("crm/leads.json") || "", /ada@example\.com/);
  assert.match(files.get("crm/appointments.json") || "", /appointment-1/);
  assert.match(files.get("bennie-studio-export.json") || "", /"exportVersion": "2\.0"/);
  const manifest = JSON.parse(files.get("manifest.json") || "{}");
  assert.equal(manifest.businessId, businessId);
  assert.equal(manifest.websiteCount, 1);
  assert.equal(manifest.leadCount, 1);
  assert.ok(manifest.reconnectRequired.includes("Bennie Studio CRM"));
});

test("customer website handover route is registered by the API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerWebsiteHandoverExportRoutes\(/);
  assert.match(api, /assertBusinessAdminAccess,\s*handleAccessError,\s*supabaseAdmin/);
});

test("website handover paginates CRM data beyond Supabase's default row cap", async () => {
  const { handler, queries } = setup({ leadCount: 1001 });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 200);
  const leadRanges = queries.filter((query) => query.table === "leads").map((query) => query.range);
  assert.deepEqual(leadRanges, [[0, 999], [1000, 1999]]);
  const files = readTarGz(response.sent);
  const leads = JSON.parse(files.get("crm/leads.json") || "[]");
  assert.equal(leads.length, 1001);
  assert.equal(leads.at(-1).id, "lead-1001");
  assert.equal(JSON.parse(files.get("manifest.json") || "{}").leadCount, 1001);
});

test("tar.gz handover archive rejects a filename that cannot fit in its USTAR header", () => {
  assert.throws(() => buildWebsiteHandoverTarGz([{ name: "x".repeat(101), content: "data" }]), /EXPORT_FILENAME_TOO_LONG/);
});
