import assert from "node:assert/strict";import {test} from "node:test";import {readFileSync} from "node:fs";import {CRM_PACKAGES,crmRecordPath} from "../src/lib/crmLabels";import {registerUnifiedCrmRoutes} from "../server/unifiedCrmRoutes.js";const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");test("CRM links preserve lead and prospect workflows and the package catalogue",()=>{assert.equal(crmRecordPath("lead","abc"),"/admin/inbound_leads?lead=abc");assert.equal(crmRecordPath("prospect","abc"),"/admin/prospect_explorer?prospect=abc");assert.ok(CRM_PACKAGES.some(p=>p[0]==="custom-woocommerce"));});test("CRM queries and mutations require existing owner auth and separate label storage",()=>{const routes=read("server/unifiedCrmRoutes.ts");assert.match(routes,/app.get\("\/api\/admin\/crm",authenticate,superAdminOnly/);assert.match(routes,/app.patch\("\/api\/admin\/crm\/labels",authenticate,superAdminOnly/);const sql=read("supabase/migrations/20261214081500_unified_crm_labels.sql");assert.match(sql,/REVOKE ALL ON SCHEMA studio_crm FROM PUBLIC,anon,authenticated/);assert.match(sql,/INSERT INTO studio_crm.record_labels/);assert.doesNotMatch(sql,/UPDATE public.leads SET marketing_consent/);});

test("CRM label updates accept their exact production request origin and reject cross-origin writes", async () => {
  let handler: any;
  let rpcCalls = 0;
  registerUnifiedCrmRoutes({
    get: () => undefined,
    patch: (path: string, ...handlers: any[]) => {
      if (path === "/api/admin/crm/labels") handler = handlers.at(-1);
    },
  } as any, {
    authenticate: (() => undefined) as any,
    superAdminOnly: (() => undefined) as any,
    supabaseAdmin: {
      async rpc(name: string) {
        assert.equal(name, "studio_crm_label");
        rpcCalls++;
        return { data: { status: 200, body: { ok: true } }, error: null };
      },
    } as any,
  });
  const invoke = async (origin: string, host: string) => {
    const response: any = {
      statusCode: 200,
      headers: {},
      setHeader(name: string, value: string) { this.headers[name] = value; },
      status(code: number) { this.statusCode = code; return this; },
      json(body: unknown) { this.body = body; return this; },
    };
    await handler({
      get(name: string) { return name === "origin" ? origin : host; },
      protocol: "https",
      hostname: host,
      socket: { remoteAddress: "203.0.113.10" },
      user: { id: "20000000-0000-4000-8000-000000000002" },
      body: { kind: "lead", id: "20000000-0000-4000-8000-000000000001", package: "unassigned", tags: [] },
    }, response);
    return response;
  };

  const priorNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    // Vercel may present the external HTTPS request through an internal HTTP
    // Express socket; the request Host plus production HTTPS scheme is the
    // authoritative browser origin, not req.protocol.
    const sameOrigin = await invoke("https://bennietay-studio-preview.vercel.app", "bennietay-studio-preview.vercel.app");
    assert.equal(sameOrigin.statusCode, 200);
    assert.deepEqual(sameOrigin.body, { ok: true });
    assert.equal(rpcCalls, 1);

    const crossOrigin = await invoke("https://attacker.example", "bennietay-studio-preview.vercel.app");
    assert.equal(crossOrigin.statusCode, 403);
    assert.deepEqual(crossOrigin.body, { error: "Invalid origin." });
    assert.equal(rpcCalls, 1);
  } finally {
    if (priorNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = priorNodeEnv;
  }
});
