import assert from "node:assert/strict";
import test from "node:test";
import { createServer, type Server } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";

const listen = async (server: Server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as { port: number }).port;
};

// Executes the actual compiled Express routes, never the production database.
// A clean cwd and explicit env keep dotenv and provider credentials isolated.
test("sales API rejects unauthorized callers and malformed privileged actions", { timeout: 20000 }, async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  let role = "business_admin";
  let status = "active";
  let leadReads = 0;
  let catalogueReads = 0;
  let writes = 0;
  let quotaWrites = 0;
  const unexpectedWrites:string[]=[];
  const database = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    // The two authenticated growth calls legitimately consume an abuse quota.
    // Exclude only that exact RPC from domain-write checks, not arbitrary POSTs.
    if(req.method==="POST" && req.url==="/rest/v1/rpc/bs_consume_abuse_quota"){quotaWrites++;return res.end(JSON.stringify([1,1,60000]));}
    if (req.method !== "GET" && req.method !== "HEAD"){writes++;unexpectedWrites.push(req.method+" "+req.url);}
    if (req.url?.startsWith("/auth/v1/user")) return res.end(JSON.stringify({ id, email: "fixture@example.test" }));
    if (req.url?.startsWith("/rest/v1/profiles")) return res.end(JSON.stringify({ id, role, status, staff_permissions: ["sales"] }));
    if (req.url?.startsWith("/rest/v1/leads")) leadReads++;
    if (req.url?.startsWith("/rest/v1/commercial_products")) catalogueReads++;
    res.end("[]");
  });
  const dbPort = await listen(database);
  const portProbe = createServer();
  const port = await listen(portProbe);
  await new Promise<void>((resolve) => portProbe.close(() => resolve()));
  const cwd = await mkdtemp(path.join(tmpdir(), "bennie-sales-api-test-"));
  const child = spawn(process.execPath, [path.resolve("dist/server.cjs")], {
    cwd,
    env: {
      PATH: process.env.PATH, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port),
      VITE_SUPABASE_URL: `http://127.0.0.1:${dbPort}`, VITE_SUPABASE_ANON_KEY: "fixture-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key", CRON_SECRET: "fixture-cron-secret",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const base = `http://127.0.0.1:${port}`;
  const paths = [
    ["POST", "/api/admin/monetisation/daily-work/outcome"], ["POST", "/api/admin/monetisation/run-internal"], ["POST", "/api/admin/monetisation/article-draft"], ["POST", "/api/admin/monetisation/discover"],
    ["POST", "/api/admin/growth/refresh-scores"], ["POST", "/api/admin/prospects/import"], ["POST", `/api/admin/prospects/${id}/convert`], ["POST", `/api/admin/prospects/${id}/outreach`],
    ["POST", "/api/admin/sales-preview-intake"], ["POST", "/api/admin/sales-preview-site"],
    ["POST", "/api/admin/sales-automation/enroll"], ["POST", "/api/admin/sales-automation/run"],
    ["POST", `/api/admin/sales-automation/messages/${id}/approve`], ["PATCH", `/api/admin/sales-automation/bookings/${id}`],
    ["DELETE", `/api/admin/businesses/${id}`],
    ["PATCH", `/api/admin/commercial-catalogue/products/${id}`],
  ];
  try {
    for (let attempt = 0; ; attempt++) {
      try { await fetch(`${base}/api/cron/sales-automation`); break; }
      catch { if (attempt >= 100 || child.exitCode !== null) throw new Error(`Fixture server failed: ${output}`); }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    for (const [method, route] of paths) {
      const unauthorized = await fetch(base + route, { method, headers: { "Content-Type": "application/json" }, body: "{}" });
      assert.equal(unauthorized.status, 401, `No token: ${route}`);
      const customer = await fetch(base + route, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-user" }, body: "{}" });
      assert.equal(customer.status, 403, `Customer role: ${route}`);
    }
    assert.equal((await fetch(`${base}/api/admin/monetisation/daily-work`)).status, 401);
    assert.equal((await fetch(`${base}/api/admin/monetisation/daily-work`, {headers:{Authorization:"Bearer fixture-user"}})).status, 403);
    assert.equal((await fetch(`${base}/api/admin/monetisation/workspace`)).status, 401);
    assert.equal((await fetch(`${base}/api/admin/monetisation/workspace`, {headers:{Authorization:"Bearer fixture-user"}})).status, 403);
    assert.equal((await fetch(`${base}/api/admin/growth/snapshot`)).status, 401);
    assert.equal((await fetch(`${base}/api/admin/growth/snapshot`, {headers:{Authorization:"Bearer fixture-user"}})).status, 403);
    assert.equal((await fetch(`${base}/api/cron/sales-automation`)).status, 401);
    role = "super_admin";
    for (const [method, route] of paths.filter(([, route]) => !route.endsWith("/run") && !route.startsWith("/api/admin/businesses/"))) {
      const response = await fetch(base + route, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-admin" }, body: JSON.stringify({ csv: 'name,email\nExample,invalid', bodyText: "" }) });
      assert.equal(response.status, 400, `Invalid action: ${route}`);
    }
    const snapshot = await fetch(`${base}/api/admin/growth/snapshot`, {headers:{Authorization:"Bearer fixture-admin"}});
    assert.equal(snapshot.status,200);
    assert.equal((await snapshot.json()).partial,true, "Missing exact counts must stay unavailable");
    const monetisation = await fetch(`${base}/api/admin/monetisation/workspace`, {headers:{Authorization:"Bearer fixture-admin"}});
    assert.equal(monetisation.status,200);
    assert.equal((await monetisation.json()).snapshot.partial,true);
    const daily = await fetch(`${base}/api/admin/monetisation/daily-work`,{headers:{Authorization:"Bearer fixture-admin"}});
    assert.equal(daily.status,200);
    assert.ok((await daily.json()).items.some((r:any)=>r.key==="qualify"));
    const worker = await fetch(`${base}/api/cron/sales-automation`, { headers: { Authorization: "Bearer fixture-cron-secret" } });
    assert.equal(worker.status, 200);
    assert.equal((await worker.json()).sent, 0);
    assert.equal(quotaWrites,8,"Only authorised rate-limited growth and monetisation requests consume quota");
    assert.equal(writes, 0, "No domain mutations or outbound messages: "+unexpectedWrites.join(", "));

    const leadReadsBeforeSuspended = leadReads;
    role = "platform_staff";
    status = "suspended";
    const suspendedStaff = await fetch(`${base}/api/admin/leads`, { headers: { Authorization: "Bearer fixture-staff" } });
    assert.equal(suspendedStaff.status, 403, "Suspended sales staff are denied");
    assert.equal(leadReads, leadReadsBeforeSuspended, "Suspended sales staff are denied before lead reads");

    role = "super_admin";
    status = "pending";
    const writesBeforePending = writes;
    const pendingAdmin = await fetch(`${base}/api/admin/commercial-catalogue`, { headers: { Authorization: "Bearer fixture-admin" } });
    assert.equal(pendingAdmin.status, 403, "Pending super-admin profiles are denied");
    assert.equal(catalogueReads, 0, "Pending super-admin profiles are denied before catalogue reads");
    for (const route of ["/api/admin/sales-preview-intake", "/api/admin/sales-preview-site"]) {
      let denied: Response;
      try {
        denied = await fetch(base + route, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-admin" }, body: "{}" });
      } catch (error) {
        throw new Error(`Pending staff preview request failed for ${route}: ${output}`, { cause: error });
      }
      assert.equal(denied.status, 403, `Pending staff profiles are denied before preview access: ${route}`);
    }
    assert.equal(writes, writesBeforePending, "Pending super-admin access has no database writes");
  } finally {
    const closed = once(child, "exit");
    if (child.exitCode === null) { child.kill("SIGTERM"); await closed; }
    database.closeAllConnections();
    await new Promise<void>((resolve) => database.close(() => resolve()));
    await rmdir(cwd);
  }
});

test("sales and super-admin endpoints reject suspended staff before protected reads", { timeout: 20000 }, async () => {
  const id = "00000000-0000-4000-8000-000000000002";
  let role = "platform_staff";
  let status = "suspended";
  let leadReads = 0;
  let catalogueReads = 0;
  const database = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url?.startsWith("/auth/v1/user")) return res.end(JSON.stringify({ id, email: "fixture@example.test" }));
    if (req.url?.startsWith("/rest/v1/profiles")) return res.end(JSON.stringify({ id, role, status, staff_permissions: ["sales"] }));
    if (req.url?.startsWith("/rest/v1/leads")) leadReads++;
    if (req.url?.startsWith("/rest/v1/commercial_products")) catalogueReads++;
    res.end("[]");
  });
  const dbPort = await listen(database);
  const portProbe = createServer();
  const port = await listen(portProbe);
  await new Promise<void>((resolve) => portProbe.close(() => resolve()));
  const cwd = await mkdtemp(path.join(tmpdir(), "bennie-admin-active-test-"));
  const child = spawn(process.execPath, [path.resolve("dist/server.cjs")], {
    cwd,
    env: {
      PATH: process.env.PATH, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port),
      VITE_SUPABASE_URL: `http://127.0.0.1:${dbPort}`, VITE_SUPABASE_ANON_KEY: "fixture-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let attempt = 0; ; attempt++) {
      try { await fetch(`${base}/api/health-check`); break; }
      catch { if (attempt >= 100 || child.exitCode !== null) throw new Error(`Fixture server failed: ${output}`); }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const sales = await fetch(`${base}/api/admin/leads`, { headers: { Authorization: "Bearer fixture-staff" } });
    assert.equal(sales.status, 403);
    assert.equal(leadReads, 0, "Suspended sales staff are denied before lead reads");

    role = "super_admin";
    status = "pending";
    const admin = await fetch(`${base}/api/admin/commercial-catalogue`, { headers: { Authorization: "Bearer fixture-admin" } });
    assert.equal(admin.status, 403);
    assert.equal(catalogueReads, 0, "Pending super-admin profiles are denied before catalogue reads");
  } finally {
    const closed = once(child, "exit");
    if (child.exitCode === null) { child.kill("SIGTERM"); await closed; }
    database.closeAllConnections();
    await new Promise<void>((resolve) => database.close(() => resolve()));
    await rmdir(cwd);
  }
});
