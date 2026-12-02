import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { readPilotRelease } from "../server/commercialPilotControls.js";
import { registerCommercialReleaseRoutes } from "../server/commercialReleaseRoutes.js";

const secret = "test-commercial-release-secret";

function setup(options: { updateMatched?: boolean } = {}) {
  const routes = new Map<string, ((...args: any[]) => unknown)[]>();
  const writes: any[] = [];
  const app = {
    get(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`GET ${path}`, handlers); },
    patch(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`PATCH ${path}`, handlers); },
  };
  const supabaseAdmin = {
    from(table: string) {
      assert.equal(table, "settings");
      const query: any = {};
      query.select = () => query;
      query.eq = () => query;
      query.update = (row: unknown) => { query.updated = row; writes.push(row); return query; };
      query.insert = (row: unknown) => { query.inserted = row; writes.push(row); return query; };
      query.maybeSingle = async () => query.updated || query.inserted
        ? { data: options.updateMatched === false ? null : { id: "commercial_pilot_release" }, error: null }
        : { data: { content: {}, updated_at: "2026-11-30T00:00:00.000Z" }, error: null };
      return query;
    },
  };
  registerCommercialReleaseRoutes({
    app,
    supabaseAdmin,
    getStripe: async () => ({ prices: { retrieve: async () => ({ active: true }) } }),
    authenticate: "authenticate",
    superAdminOnly: "super-admin",
    rateLimit: (settings: unknown) => ({ rateLimit: settings }),
    z,
    validateBody: (schema: any, req: any, res: any) => {
      const result = schema.safeParse(req.body);
      if (result.success) return result.data;
      res.status(400).json({ error: "Invalid body" });
      return null;
    },
    previewClaimSecret: () => secret,
  });
  return { routes, writes };
}

async function invoke(handler: (...args: any[]) => unknown, req: any = {}) {
  const out: any = { statusCode: 200, headers: {} };
  const res = {
    setHeader(name: string, value: string) { out.headers[name] = value; return this; },
    status(code: number) { out.statusCode = code; return this; },
    json(body: unknown) { out.body = body; return this; },
  };
  await handler(req, res);
  return out;
}

test("commercial readiness and pilot controls are registered behind active super-admin auth", () => {
  const api = readFileSync("api/index.ts", "utf8");
  const proposals = readFileSync("server/proposalRoutes.ts", "utf8");
  assert.match(api, /registerCommercialReleaseRoutes\(/);
  assert.match(api, /registerProposalRoutes\(/);
  assert.match(proposals, /getPilotRelease\(supabaseAdmin, proposal\.config\.pilotId, previewClaimSecret\(\)\)/);
  const { routes } = setup();
  const readiness = routes.get("GET /api/admin/commercial-readiness")!;
  const pilotRead = routes.get("GET /api/admin/commercial-pilot-controls")!;
  const pilotWrite = routes.get("PATCH /api/admin/commercial-pilot-controls")!;
  assert.equal(readiness[0], "authenticate");
  assert.equal(readiness[1], "super-admin");
  assert.equal((readiness[2] as any).rateLimit.keyPrefix, "commercial-readiness");
  assert.equal(pilotRead[0], "authenticate");
  assert.equal(pilotRead[1], "super-admin");
  assert.equal(pilotWrite[0], "authenticate");
  assert.equal(pilotWrite[1], "super-admin");
  assert.equal((pilotWrite[2] as any).rateLimit.keyPrefix, "pilot-release");
});

test("pilot release updates require explicit confirmation and save a verifiable signature", async () => {
  const { routes, writes } = setup();
  const response = await invoke(routes.get("PATCH /api/admin/commercial-pilot-controls")![3], {
    body: {
      id: "website-care",
      enabled: true,
      terms: "One approved test customer with a reviewed support scope.",
      confirmation: "APPROVE COMMERCIAL PILOT",
    },
    user: { id: "admin-1" },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(writes.length, 1);
  const written = writes[0].content["website-care"];
  assert.deepEqual(readPilotRelease("website-care", written, secret), {
    enabled: true,
    terms: "One approved test customer with a reviewed support scope.",
    approvedAt: written.approvedAt,
    approvedBy: "admin-1",
  });
});

test("pilot release compare-and-swap conflicts require the operator to refresh", async () => {
  const { routes, writes } = setup({ updateMatched: false });
  const response = await invoke(routes.get("PATCH /api/admin/commercial-pilot-controls")![3], {
    body: {
      id: "website-care",
      enabled: false,
      terms: "Disable the pilot until customer support is ready.",
      confirmation: "APPROVE COMMERCIAL PILOT",
    },
    user: { id: "admin-1" },
  });
  assert.equal(response.statusCode, 409);
  assert.equal(writes.length, 1);
  assert.deepEqual(response.body, { error: "Settings changed; refresh and retry." });
});

test("pilot control reads are private and expose only verified releases", async () => {
  const { routes } = setup();
  const response = await invoke(routes.get("GET /api/admin/commercial-pilot-controls")![2]);
  assert.equal(response.headers["Cache-Control"], "no-store");
  assert.equal(response.body.updatedAt, "2026-11-30T00:00:00.000Z");
  assert.equal(response.body.releases["website-care"], null);
});
