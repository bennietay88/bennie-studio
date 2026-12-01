import assert from "node:assert/strict";
import test from "node:test";
import { registerCustomDomainResolveRoutes } from "../server/customDomainResolveRoutes.ts";

const site = {
  id: "site-1",
  business_id: "business-1",
  custom_domain: "example.com",
  status: "published",
  is_primary: false,
  is_internal_pilot: false,
  custom_domain_status: "connected",
  custom_domain_verified_at: "2026-11-01T00:00:00.000Z",
  custom_domain_permission_confirmed: true,
  custom_domain_suspended: false,
  ssl_status: "issued",
};

function setup(owner: Record<string, unknown>, host = "example.com") {
  const handlers: Record<string, Function> = {};
  const selections: Array<{ table: string; columns: string }> = [];
  const app = { get(path: string, ...args: Function[]) { handlers[path] = args.at(-1)!; } } as any;
  const supabaseAdmin = {
    from(table: string) {
      const query: any = {
        select(columns: string) { selections.push({ table, columns }); return query; },
        eq() { return query; },
        limit() { return query; },
        is() { return query; },
        order() { return query; },
        maybeSingle: async () => table === "businesses" ? { data: owner, error: null } : { data: site, error: null },
        then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
          const result = { data: [site], error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    },
    rpc: async () => ({ data: true, error: null }),
  };
  registerCustomDomainResolveRoutes(app, supabaseAdmin);
  const result: any = { headers: {}, statusCode: 200 };
  const res = {
    setHeader(name: string, value: string) { result.headers[name] = value; return this; },
    status(code: number) { result.statusCode = code; return this; },
    json(body: unknown) { result.body = body; return this; },
  };
  return {
    call: () => handlers["/api/custom-domain/resolve"]({ query: { host, content: "1" }, headers: {} }, res),
    result,
    selections,
  };
}

test("secondary custom domains use the shared active trial/grace subscription policy", async () => {
  const previous = {
    draft: process.env.MULTI_SITE_DRAFT_LIFECYCLE,
    domains: process.env.MULTI_SITE_DOMAINS,
    publication: process.env.MULTI_SITE_PUBLICATION,
  };
  process.env.MULTI_SITE_DRAFT_LIFECYCLE = "true";
  process.env.MULTI_SITE_DOMAINS = "true";
  process.env.MULTI_SITE_PUBLICATION = "true";
  try {
    const trial = setup({ id: "business-1", name: "Example", status: "active", subscription_status: "trialing", trial_ends_at: "2099-01-01T00:00:00.000Z" });
    await trial.call();
    assert.equal(trial.result.statusCode, 200);
    assert.equal(trial.result.body.website.id, "site-1");
    assert.equal(trial.result.headers["Cache-Control"], "private, no-store");
    assert.ok(trial.selections.some(({ table, columns }) => table === "businesses" && columns.includes("subscription_grace_until,trial_ends_at")));

    const expiredTrial = setup({ id: "business-1", name: "Example", status: "active", subscription_status: "trialing", trial_ends_at: "2000-01-01T00:00:00.000Z" });
    await expiredTrial.call();
    assert.equal(expiredTrial.result.statusCode, 403);
    assert.equal(expiredTrial.result.body.code, "BUSINESS_INACTIVE");

    const grace = setup({ id: "business-1", name: "Example", status: "active", subscription_status: "past_due", subscription_grace_until: "2099-01-01T00:00:00.000Z" });
    await grace.call();
    assert.equal(grace.result.statusCode, 200);
  } finally {
    for (const [key, value] of Object.entries({
      MULTI_SITE_DRAFT_LIFECYCLE: previous.draft,
      MULTI_SITE_DOMAINS: previous.domains,
      MULTI_SITE_PUBLICATION: previous.publication,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("domain resolution marks even early not-found responses as private and uncacheable", async () => {
  const missing = setup({}, "preview.vercel.app");
  await missing.call();
  assert.equal(missing.result.statusCode, 404);
  assert.equal(missing.result.headers["Cache-Control"], "private, no-store");
});
