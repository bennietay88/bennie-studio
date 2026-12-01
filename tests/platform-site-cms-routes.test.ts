import assert from "node:assert/strict";
import test from "node:test";
import { registerPlatformSiteCmsRoutes } from "../server/platformSiteCmsRoutes.ts";
import { validatePlatformSiteCms } from "../server/platformSiteCms.ts";

const validContent = {
  header: { navigation: [{ label: "Home", href: "/" }] },
  pages: { "/about": { replacePageContent: true, sections: [{ type: "rich_text" }] } },
};

function makeHarness(initial: any = { published: { version: 1 }, revisions: [] }) {
  const routes: Array<{ method: string; path: string; handlers: Function[] }> = [];
  const writes: any[] = [];
  const auth = () => undefined;
  const superAdmin = () => undefined;
  const rateLimit = (options: any) => Object.assign(() => undefined, { options });
  const supabaseAdmin = {
    from(table: string) {
      assert.equal(table, "settings");
      const query: any = {
        select() { return query; },
        eq() { return query; },
        maybeSingle: async () => ({ data: { content: initial, updated_at: "2026-01-01T00:00:00.000Z" }, error: null }),
        upsert(row: any) { writes.push(row); return { error: null }; },
      };
      return query;
    },
  };
  const app = Object.fromEntries(["get", "put", "post"].map((method) => [method, (path: string, ...handlers: Function[]) => routes.push({ method, path, handlers })])) as any;
  registerPlatformSiteCmsRoutes(app, {
    supabaseAdmin,
    authenticate: auth,
    superAdminOnly: superAdmin,
    rateLimit,
    validateBody: (schema, req, res) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ error: "Invalid body" }); return null; }
      return parsed.data;
    },
  });
  return { routes, writes, auth, superAdmin };
}

test("platform CMS validation retains safe path, navigation, section, and size limits", () => {
  assert.equal(validatePlatformSiteCms(validContent), null);
  assert.match(validatePlatformSiteCms({ ...validContent, pages: { "/private": {} } }) || "", /unsupported page path/);
  assert.match(validatePlatformSiteCms({ ...validContent, header: { navigation: [{ label: "Bad", href: "//evil.example" }] } }) || "", /safe site or HTTPS/);
  assert.match(validatePlatformSiteCms({ ...validContent, pages: { "/about": { primaryCtaHref: "javascript:alert(1)" } } }) || "", /safe site page/);
  assert.match(validatePlatformSiteCms({ ...validContent, oversized: "x".repeat(500_001) }) || "", /500 KB/);
});

test("platform CMS routes preserve privileged middleware and publish revision behavior", async () => {
  const harness = makeHarness({ published: { version: 1 }, publishedAt: "2026-01-01T00:00:00.000Z", revisions: [{ version: 0 }] });
  const publicRoute = harness.routes.find(({ method, path }) => method === "get" && path === "/api/public/platform-site-cms");
  const adminRoute = harness.routes.find(({ method, path }) => method === "put" && path === "/api/admin/platform-site-cms");
  const publishRoute = harness.routes.find(({ method, path }) => method === "post" && path === "/api/admin/platform-site-cms/publish");
  assert.ok(publicRoute && adminRoute && publishRoute);
  assert.equal(adminRoute.handlers[0], harness.auth);
  assert.equal(adminRoute.handlers[1], harness.superAdmin);
  assert.equal(publishRoute.handlers[0], harness.auth);
  assert.equal(publishRoute.handlers[1], harness.superAdmin);

  const result: any = { headers: {}, statusCode: 200 };
  const res = {
    status(code: number) { result.statusCode = code; return this; },
    setHeader(name: string, value: string) { result.headers[name] = value; return this; },
    json(body: any) { result.body = body; return this; },
  };
  await publishRoute.handlers.at(-1)!({ body: { content: validContent } }, res);
  assert.equal(result.statusCode, 200);
  assert.equal(harness.writes.length, 1);
  assert.deepEqual(harness.writes[0].content.published, validContent);
  assert.deepEqual(harness.writes[0].content.revisions[0], { publishedAt: "2026-01-01T00:00:00.000Z", content: { version: 1 } });
  assert.deepEqual(harness.writes[0].content.revisions.slice(1), [{ version: 0 }]);
});
