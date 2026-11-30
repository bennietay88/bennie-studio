import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerWebsiteRevisionRoutes } from "../server/websiteRevisionRoutes.js";

const websiteId = "11111111-1111-4111-8111-111111111111";
const website = {
  id: websiteId,
  business_id: "22222222-2222-4222-8222-222222222222",
  status: "published",
  pages: [{ slug: "home" }],
  theme: { color: "blue" },
  seo: { title: "Public title", internal_secret: "must not be stored" },
  updated_at: "2026-11-30T00:00:00.000Z",
};

function setup(accessError: Error | null = null, existingRevisions: any[] = []) {
  const handlers: Record<string, any> = {};
  const reads: string[] = [];
  const writes: any[] = [];
  const accessCalls: any[] = [];
  const app = {
    get: (path: string, _auth: any, handler: any) => { handlers.GET = handler; handlers.GET_PATH = path; },
    post: (path: string, _auth: any, handler: any) => { handlers.POST = handler; handlers.POST_PATH = path; },
  };
  const supabaseAdmin = {
    from(table: string) {
      reads.push(table);
      const query: any = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => table === "websites"
          ? { data: website, error: null }
          : { data: { content: { revisions: existingRevisions } }, error: null },
        upsert: async (value: any) => { writes.push(value); return { error: null }; },
      };
      return query;
    },
  };
  const assertBusinessRoleAccess = async (_userId: string, businessId: string, options: any) => {
    accessCalls.push({ businessId, options });
    if (accessError) throw accessError;
  };
  const handleAccessError = (res: any, error: Error) => res.status(error.message === "ACCOUNT_DISABLED" ? 403 : 404).json({ error: error.message });
  registerWebsiteRevisionRoutes({ app, authenticate: "auth", uuidSchema: z.string().uuid(), supabaseAdmin, assertBusinessRoleAccess, handleAccessError });
  const output: any = { statusCode: 200, body: null, headers: {} };
  const res: any = {
    status(code: number) { output.statusCode = code; return this; },
    json(body: any) { output.body = body; return this; },
    setHeader(name: string, value: string) { output.headers[name] = value; },
  };
  return { handlers, reads, writes, accessCalls, output, invoke: (method: "GET" | "POST") => handlers[method]({ params: { websiteId }, user: { id: "user-1" } }, res) };
}

test("inactive business profiles receive 403 before either route reads or writes revision settings", async () => {
  for (const method of ["GET", "POST"] as const) {
    const state = setup(new Error("ACCOUNT_DISABLED"));
    await state.invoke(method);
    assert.equal(state.output.statusCode, 403);
    assert.deepEqual(state.reads, ["websites"]);
    assert.deepEqual(state.writes, []);
    assert.deepEqual(state.accessCalls[0], {
      businessId: website.business_id,
      options: { customerRoles: ["business_admin"], platformPermissions: ["delivery"] },
    });
  }
});

test("authorized snapshots keep private caching, revision limits and the SEO allowlist", async () => {
  const state = setup(null, Array.from({ length: 5 }, (_, index) => ({ id: `old-${index}`, content: {} })));
  await state.invoke("POST");
  assert.equal(state.output.statusCode, 200);
  assert.equal(state.output.headers["Cache-Control"], "private, no-store");
  assert.equal(state.output.body.revisions.length, 5);
  assert.equal(state.writes.length, 1);
  const saved = state.writes[0].content.revisions[0];
  assert.deepEqual(saved.content.seo, { title: "Public title" });
  assert.equal(JSON.stringify(saved).includes("internal_secret"), false);
  assert.deepEqual(state.reads, ["websites", "settings", "settings"]);
});

test("authorized revision reads preserve the private response contract", async () => {
  const revisions = [{ id: "revision-1", content: { pages: [] } }];
  const state = setup(null, revisions);
  await state.invoke("GET");
  assert.equal(state.output.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(state.output.body.revisions, revisions);
});
