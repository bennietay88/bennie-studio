import assert from "node:assert/strict";
import test from "node:test";
import { registerPublicSiteConfigRoutes } from "../server/publicSiteConfigRoutes.ts";

function setup(options: { settingsError?: Error; postsError?: Error; settings?: any[]; posts?: any[] } = {}) {
  let handler: Function | undefined;
  const calls: Array<{ table: string; method: string; args: any[] }> = [];
  const app = { get(_path: string, ...handlers: Function[]) { handler = handlers.at(-1); } } as any;
  const supabaseAdmin = {
    from(table: string) {
      const query: any = {
        select(...args: any[]) { calls.push({ table, method: "select", args }); return query; },
        in(...args: any[]) { calls.push({ table, method: "in", args }); return query; },
        eq(...args: any[]) { calls.push({ table, method: "eq", args }); return query; },
        order(...args: any[]) { calls.push({ table, method: "order", args }); return query; },
        limit(...args: any[]) { calls.push({ table, method: "limit", args }); return query; },
        then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
          const result = table === "settings"
            ? { data: options.settings ?? [
              { id: "platform", content: { name: "Bennie", supportEmail: "hello@example.com", secret: "must-not-leak" } },
              { id: "landing_page", content: { publicProofTestimonialIds: ["proof-1"] } },
              { id: "platform_policies", content: { policies: [{ id: "published", status: "published" }, { id: "draft", status: "draft" }] } },
            ], error: options.settingsError ?? null }
            : { data: options.posts ?? [{ id: "post-1", status: "published", is_platform_post: true }], error: options.postsError ?? null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    },
  };
  const rateLimit = (options: any) => Object.assign(() => undefined, { options });
  registerPublicSiteConfigRoutes(app, { supabaseAdmin, rateLimit });
  const response: any = { statusCode: 200, headers: {} };
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    setHeader(name: string, value: string) { response.headers[name] = value; return this; },
    json(body: unknown) { response.body = body; return this; },
  };
  return { invoke: () => handler!({}, res), response, calls };
}

test("public site config allowlists platform keys and only returns published policies", async () => {
  const previous = process.env.E2E_TEST;
  delete process.env.E2E_TEST;
  try {
    const { invoke, response, calls } = setup({ postsError: new Error("posts unavailable") });
    await invoke();
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.platform, { name: "Bennie", supportEmail: "hello@example.com", publicProofTestimonialIds: ["proof-1"] });
    assert.deepEqual(response.body.policies, [{ id: "published", status: "published" }]);
    assert.deepEqual(response.body.posts, []);
    assert.equal(response.headers["Cache-Control"], "private, no-store");
    assert.equal(response.headers["Vercel-CDN-Cache-Control"], undefined);
    assert.ok(calls.some(({ table, method, args }) => table === "settings" && method === "in" && args[1].join(",") === "platform,platform_policies,landing_page"));
    assert.ok(calls.some(({ table, method, args }) => table === "posts" && method === "limit" && args[0] === 3));
    assert.ok(calls.some(({ table, method, args }) => table === "posts" && method === "eq" && args[0] === "is_platform_post" && args[1] === true));
  } finally {
    if (previous === undefined) delete process.env.E2E_TEST;
    else process.env.E2E_TEST = previous;
  }
});

test("site config preserves E2E fallback and fails closed on settings errors", async () => {
  const previous = process.env.E2E_TEST;
  process.env.E2E_TEST = "true";
  try {
    const e2e = setup();
    await e2e.invoke();
    assert.deepEqual(e2e.response.body, { platform: {}, landingPage: null, policies: [], posts: [] });
    assert.equal(e2e.calls.length, 0);
  } finally {
    if (previous === undefined) delete process.env.E2E_TEST;
    else process.env.E2E_TEST = previous;
  }
  const failed = setup({ settingsError: new Error("settings unavailable") });
  delete process.env.E2E_TEST;
  await failed.invoke();
  assert.equal(failed.response.statusCode, 500);
  assert.deepEqual(failed.response.body, { error: "Public site settings are unavailable" });
});
