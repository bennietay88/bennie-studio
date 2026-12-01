import assert from "node:assert/strict";
import test from "node:test";
import { registerStudioShowcaseRoutes } from "../server/studioShowcaseRoutes.ts";

function harness() {
  const routes: Array<{ method: string; path: string; handlers: Function[] }> = [];
  const auth = () => undefined;
  const superAdmin = () => undefined;
  const paths: string[] = [];
  const routeWrites: any[] = [];
  const supabaseAdmin = {
    from: (table: string) => {
      assert.equal(table, "settings");
      const query: any = {
        select() { return query; },
        eq() { return query; },
        maybeSingle: async () => ({ data: { content: { showcases: { "dental-clinic": { title: "Dental" } }, portfolio: [{ slug: "live", published: true }, { slug: "draft", published: false }] }, updated_at: "2026-01-01" }, error: null }),
        upsert(row: any) { routeWrites.push(row); return { error: null }; },
      };
      return query;
    },
    storage: {
      getBucket: async () => ({ data: { public: true }, error: null }),
      from: (bucket: string) => ({
        createSignedUploadUrl: async (path: string) => { paths.push(`${bucket}/${path}`); return { data: { token: "signed-token" }, error: null }; },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://storage.example/${bucket}/${path}` } }),
      }),
    },
  };
  const app = Object.fromEntries(["get", "put", "post"].map((method) => [method, (path: string, ...handlers: Function[]) => routes.push({ method, path, handlers })])) as any;
  const rateLimit = (options: any) => Object.assign(() => undefined, { options });
  registerStudioShowcaseRoutes(app, {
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
  return { routes, auth, superAdmin, paths };
}

function response() {
  const result: any = { headers: {}, statusCode: 200 };
  return {
    result,
    res: {
      status(code: number) { result.statusCode = code; return this; },
      setHeader(name: string, value: string) { result.headers[name] = value; return this; },
      json(body: unknown) { result.body = body; return this; },
    },
  };
}

test("studio showcase public reads expose only published portfolio records", async () => {
  const harnessResult = harness();
  const route = harnessResult.routes.find(({ method, path }) => method === "get" && path === "/api/public/studio-showcases")!;
  const { res, result } = response();
  await route.handlers.at(-1)!({}, res);
  assert.deepEqual(result.body.portfolio, [{ slug: "live", published: true }]);
  assert.equal(result.headers["Cache-Control"], "public, max-age=30, stale-while-revalidate=120");
  assert.equal(result.headers["Vercel-CDN-Cache-Control"], "public, s-maxage=30, stale-while-revalidate=60");
});

test("studio portfolio upload is super-admin-only and returns a bounded signed asset path", async () => {
  const harnessResult = harness();
  const route = harnessResult.routes.find(({ method, path }) => method === "post" && path === "/api/admin/studio-portfolio/upload-url")!;
  assert.equal(route.handlers[0], harnessResult.auth);
  assert.equal(route.handlers[1], harnessResult.superAdmin);
  const { res, result } = response();
  await route.handlers.at(-1)!({ body: { slug: "dental-clinic", slot: "coverImage", mimeType: "image/webp", size: 1024 } }, res);
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.bucket, "website-assets");
  assert.equal(result.body.token, "signed-token");
  assert.match(result.body.path, /^portfolio\/dental-clinic\/coverImage-[0-9a-f-]{36}\.webp$/i);
  assert.equal(result.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(harnessResult.paths, [`website-assets/${result.body.path}`]);

  const denied = response();
  await route.handlers.at(-1)!({ body: { slug: "../escape", slot: "coverImage", mimeType: "image/webp", size: 1024 } }, denied.res);
  assert.equal(denied.result.statusCode, 400);
});
