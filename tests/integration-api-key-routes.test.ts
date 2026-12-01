import assert from "node:assert/strict";
import test from "node:test";
import { registerIntegrationApiKeyRoutes } from "../server/integrationApiKeyRoutes.js";

const businessId = "business-1";
const keyId = "key-1";
const rawKey = "gros_0123456789ab.abcdefghijklmnopqrstuvwxyz123456";

function setup(accessError: Error | null = null) {
  const handlers: Record<string, any> = {};
  const db: any[] = [];
  const accessCalls: any[] = [];
  const app = {
    get: (_path: string, _auth: any, handler: any) => { handlers.get = handler; },
    post: (_path: string, _auth: any, handler: any) => { handlers.post = handler; },
    delete: (_path: string, _auth: any, handler: any) => { handlers.delete = handler; },
  };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table, filters: [], action: "read" };
      db.push(query);
      query.select = (projection: string) => { query.projection = projection; return query; };
      query.eq = (column: string, value: string) => { query.filters.push([column, value]); return query; };
      query.order = () => query;
      query.insert = (value: any) => { query.action = "insert"; query.value = value; return query; };
      query.update = (value: any) => { query.action = "update"; query.value = value; return query; };
      query.single = async () => ({ data: { id: keyId, business_id: businessId, key_prefix: rawKey.split(".")[0], name: "CRM", is_active: true }, error: null });
      return query;
    },
  };
  const assertBusinessAdminAccess = async (userId: string, selectedBusinessId: string) => {
    accessCalls.push({ userId, businessId: selectedBusinessId });
    if (accessError) throw accessError;
  };
  const handleAccessError = (res: any, error: Error) => res.status(error.message === "ACCOUNT_DISABLED" ? 403 : 404).json({ error: error.message });
  registerIntegrationApiKeyRoutes({
    app,
    authenticate: "auth",
    supabaseAdmin,
    assertBusinessAdminAccess,
    handleAccessError,
    safeErrorMessage: () => "Request failed",
    generateIntegrationApiKey: () => rawKey,
    hashIntegrationApiKey: (key) => `sha256:${key}`,
  });
  const makeResponse = () => {
    const output: any = { statusCode: 200, body: null };
    const res: any = {
      status(code: number) { output.statusCode = code; return this; },
      json(body: any) { output.body = body; return this; },
    };
    return { res, output };
  };
  const request = (body = {}) => ({ params: { businessId, keyId }, body, user: { id: "user-1" } });
  return { handlers, db, accessCalls, request, makeResponse };
}

test("disabled profiles get the shared 403 before API-key data access", async () => {
  for (const method of ["get", "post", "delete"] as const) {
    const state = setup(new Error("ACCOUNT_DISABLED"));
    const { res, output } = state.makeResponse();
    await state.handlers[method](state.request({ name: "CRM" }), res);
    assert.equal(output.statusCode, 403, method);
    assert.deepEqual(state.db, [], method);
    assert.deepEqual(state.accessCalls, [{ userId: "user-1", businessId }], method);
  }
});

test("API-key creation stores only a digest and reveals the raw key once", async () => {
  const state = setup();
  const { res, output } = state.makeResponse();
  await state.handlers.post(state.request({ name: " CRM " }), res);
  assert.equal(output.statusCode, 201);
  assert.equal(output.body.rawApiKey, rawKey);
  assert.equal(state.db.length, 1);
  assert.equal(state.db[0].action, "insert");
  assert.equal(state.db[0].value.business_id, businessId);
  assert.equal(state.db[0].value.name, "CRM");
  assert.equal(state.db[0].value.key_hash, `sha256:${rawKey}`);
  assert.equal("rawApiKey" in state.db[0].value, false);
});

test("API-key revocation constrains the mutation by tenant and key ID", async () => {
  const state = setup();
  const { res, output } = state.makeResponse();
  await state.handlers.delete(state.request(), res);
  assert.equal(output.statusCode, 200);
  assert.deepEqual(state.db[0].filters, [["id", keyId], ["business_id", businessId]]);
  assert.deepEqual(state.db[0].value, { is_active: false });
});

test("API-key creation rejects empty names before access or database queries", async () => {
  const state = setup();
  const { res, output } = state.makeResponse();
  await state.handlers.post(state.request({ name: "  " }), res);
  assert.equal(output.statusCode, 400);
  assert.deepEqual(state.db, []);
  assert.deepEqual(state.accessCalls, []);
});
