import assert from "node:assert/strict";
import test from "node:test";
import { registerProspectConsentImportRoutes } from "../server/prospectConsentImportRoutes.js";

const evidence = {
  consent_email: "person@example.com",
  consent_timestamp: "2026-01-01T00:00:00.000Z",
  consent_source: "Verified signup record #123",
  contact_jurisdiction: "MY",
  contact_recipient_type: "individual",
  marketing_consent: true,
};

function setup(options: { role?: string; status?: string; body?: any; prospect?: any } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  let limiterOptions: any;
  const calls: string[] = [];
  const app = {
    post(path: string, _auth: unknown, _limiter: unknown, routeHandler: typeof handler) {
      assert.equal(path, "/api/admin/prospects/consent-import");
      handler = routeHandler;
    },
  };
  const prospect = options.prospect || {
    id: "prospect-1",
    contact_email: evidence.consent_email,
    name: "Example",
    consent_timestamp: null,
    status: "new",
    outreach_status: "not_contacted",
  };
  const builder: any = {
    select() { return builder; },
    ilike() { return builder; },
    limit() { return builder; },
    then(resolve: (value: any) => unknown, reject: (error: unknown) => unknown) {
      return Promise.resolve({ data: [prospect], error: null }).then(resolve, reject);
    },
    insert() { calls.push("insert"); return Promise.resolve({ error: null }); },
    update() { calls.push("update"); return builder; },
    eq() { return builder; },
    is() { return builder; },
    maybeSingle: async () => ({ data: { id: prospect.id }, error: null }),
  };
  const supabaseAdmin = {
    from(table: string) {
      calls.push(`from:${table}`);
      return builder;
    },
  };
  registerProspectConsentImportRoutes({
    app,
    authenticate: "auth-middleware",
    rateLimit: (input: any) => { limiterOptions = input; return "rate-limit-middleware"; },
    getClientIp: () => "127.0.0.1",
    validateBody: (_schema, _req, _res) => options.body === undefined
      ? { csv: "signed evidence", dryRun: true }
      : options.body,
    getProfileForUser: async () => ({ role: options.role || "super_admin", status: options.status || "active" }),
    parseRecipientConsentCsv: () => [evidence],
    supabaseAdmin,
    exactEmailPattern: (email) => email,
    isSalesSuppressed: async () => false,
  });
  assert.ok(handler);
  return { handler: handler!, limiterOptions, calls };
}

async function invoke(handler: (req: any, res: any) => Promise<any>, user: any = { id: "user-1" }) {
  const response: { statusCode: number; body?: any } = { statusCode: 200 };
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
  };
  await handler({ user, body: {} }, res);
  return response;
}

test("consent import is rate limited per signed-in actor and defaults to dry run", async () => {
  const { handler, limiterOptions, calls } = setup();
  assert.equal(limiterOptions.max, 10);
  assert.equal(limiterOptions.windowMs, 60_000);
  assert.equal(limiterOptions.key({ user: { id: "actor-1" } }), "actor-1");
  assert.equal(limiterOptions.key({ user: {} }), "127.0.0.1");
  const response = await invoke(handler);
  assert.deepEqual(response.body, { dryRun: true, results: [{ row: 2, status: "ready" }] });
  assert.deepEqual(calls, ["from:prospects"]);
});

test("consent import requires super-admin access before reading prospects", async () => {
  const { handler, calls } = setup({ role: "business_admin" });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Super admin required" });
  assert.deepEqual(calls, []);
});

test("disabled super-admin cannot import consent evidence", async () => {
  const { handler, calls } = setup({ status: "suspended" });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(calls, []);
});

test("consent import stops before profile or database access when body validation fails", async () => {
  let profileReads = 0;
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  registerProspectConsentImportRoutes({
    app: { post(_path: string, _auth: unknown, _limiter: unknown, routeHandler: typeof handler) { handler = routeHandler; } },
    authenticate: "auth",
    rateLimit: () => "rate-limit",
    getClientIp: () => "127.0.0.1",
    validateBody: () => null,
    getProfileForUser: async () => { profileReads++; return { role: "super_admin" }; },
    parseRecipientConsentCsv: () => [],
    supabaseAdmin: { from() { throw new Error("unexpected database access"); } },
    exactEmailPattern: (email) => email,
    isSalesSuppressed: async () => false,
  });
  assert.ok(handler);
  await invoke(handler);
  assert.equal(profileReads, 0);
});

test("original evidence repairs an incomplete already opted-in record at the same timestamp", async () => {
  const {handler,calls}=setup({body:{csv:"original evidence",dryRun:false},prospect:{
    id:"p1",name:"Example",contact_email:evidence.consent_email,marketing_consent:true,
    consent_timestamp:evidence.consent_timestamp,status:"new",outreach_status:"not_contacted",
  }});
  const response=await invoke(handler);
  assert.deepEqual(response.body.results,[{row:2,status:"imported"}]);
  assert.ok(calls.includes("update"));
});
test("same timestamp cannot replace withdrawal or a complete permission record", async () => {
  for(const prospect of [
    {...evidence,contact_lawful_basis:"consent",marketing_consent:false},
    {...evidence,contact_lawful_basis:"consent",marketing_consent:true},
    {...evidence,consent_timestamp:"2026-01-02T00:00:00Z",marketing_consent:true},
  ]){
    const {handler,calls}=setup({body:{csv:"original evidence",dryRun:false},prospect:{
      id:"p1",name:"Example",contact_email:evidence.consent_email,status:"new",outreach_status:"not_contacted",...prospect,
    }});
    const response=await invoke(handler);
    assert.deepEqual(response.body.results,[{row:2,status:"existing_or_newer_evidence"}]);
    assert.equal(calls.includes("update"),false);
  }
});
