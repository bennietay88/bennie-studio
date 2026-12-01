import assert from "node:assert/strict";
import test from "node:test";
import { registerSystemStatusRoutes } from "../server/systemStatusRoutes.js";

function makeRoute({ databaseError = null, schemaVersion = null, schemaError = null }: any = {}) {
  let handler: any;
  let registration: any[] = [];
  const projections: Record<string, string> = {};
  const app = { get: (path: string, ...handlers: any[]) => { registration = [path, ...handlers]; handler = handlers.at(-1); } };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = {
        select(projection: string) { projections[table] = projection; return query; },
        limit: async () => ({ error: databaseError }),
        eq: () => query,
        maybeSingle: async () => ({ data: schemaVersion, error: schemaError }),
      };
      return query;
    },
  };
  registerSystemStatusRoutes({ app, authenticate: "authenticate", supabaseAdmin });
  const output: any = { statusCode: 200, body: null };
  const res: any = {
    status(code: number) { output.statusCode = code; return this; },
    json(body: any) { output.body = body; return this; },
  };
  return { handler, output, registration, projections, invoke: () => handler({}, res) };
}

test("system status is authenticated and only returns the readiness fields used by the customer page", async () => {
  const state = makeRoute({ schemaVersion: { version: "202606250001_operational_readiness", applied_at: "2026-11-01" } });
  assert.deepEqual(state.registration.slice(0, 2), ["/api/system/status", "authenticate"]);
  await state.invoke();
  assert.equal(state.output.body.status, "ok");
  assert.equal(state.output.body.schema.requiredVersion, "202606250001_operational_readiness");
  assert.deepEqual(Object.keys(state.output.body).sort(), ["database", "schema", "status", "timestamp"]);
  assert.equal(state.projections.platform_schema_versions, "version,applied_at");
});

test("system status hides raw database and schema errors", async () => {
  const secretMessage = "secret-project-url service_role=private-marker";
  const state = makeRoute({ databaseError: { message: secretMessage }, schemaError: { message: secretMessage } });
  await state.invoke();
  assert.equal(state.output.body.status, "degraded");
  assert.equal(JSON.stringify(state.output.body).includes(secretMessage), false);
  assert.equal(state.output.body.database.message, "Database connectivity check failed.");
  assert.equal(state.output.body.schema.message, "Required schema migration has not been recorded yet.");
});
