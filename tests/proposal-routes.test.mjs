import assert from "node:assert/strict";
import test from "node:test";
import { registerProposalRoutes } from "../server/proposalRoutes.ts";

const proposalId = "00000000-0000-4000-8000-000000000101";
const secret = "proposal-route-test-secret";

function response() {
  const out = { statusCode: 200, payload: undefined, headers: {} };
  return {
    out,
    res: {
      status(code) { out.statusCode = code; return this; },
      json(body) { out.payload = body; return this; },
      setHeader(name, value) { out.headers[name] = value; return this; },
    },
  };
}

function harness(overrides = {}) {
  const routes = [];
  const app = {
    get(path, ...handlers) { routes.push({ method: "GET", path, handlers }); },
    post(path, ...handlers) { routes.push({ method: "POST", path, handlers }); },
  };
  const calls = { reads: [], writes: [], stripe: 0, releases: 0, rateLimits: [] };
  const authenticate = () => undefined;
  const superAdminOnly = () => undefined;
  const proposal = {
    id: proposalId,
    status: "Sent",
    title: "Website scope",
    package_name: "Managed Website",
    value: 49,
    setup_fee: 99,
    expires_at: "2027-06-30",
    scope: "Three page service-business website",
    outcome: "Approved website scope",
    config: { currency: "USD", commitmentMonths: 1 },
    checkout_url: null,
    proposal_token: proposalId,
    view_count: 2,
    first_viewed_at: "2026-12-01T00:00:00.000Z",
    last_viewed_at: "2026-12-01T00:00:00.000Z",
    businesses: { name: "Example Business" },
    leads: { name: "Customer", email: "customer@example.com" },
    internal_secret: "must-not-be-returned",
  };
  const db = {
    from(table) {
      const query = { table, columns: "", updated: null, inserted: null };
      query.select = (columns) => { query.columns = columns; return query; };
      query.eq = (...args) => { calls.reads.push([table, "eq", ...args]); return query; };
      query.gte = (...args) => { calls.reads.push([table, "gte", ...args]); return query; };
      query.contains = (...args) => { calls.reads.push([table, "contains", ...args]); return query; };
      query.limit = (value) => { calls.reads.push([table, "limit", value]); return query; };
      query.maybeSingle = async () => {
        calls.reads.push([table, "maybeSingle", query.columns]);
        if (table === "proposal_events") return { data: { id: "recent-view" }, error: null };
        return { data: proposal, error: null };
      };
      query.single = async () => { calls.reads.push([table, "single", query.columns]); return { data: proposal, error: null }; };
      query.update = (value) => { query.updated = value; calls.writes.push([table, "update", value]); return query; };
      query.insert = (value) => { query.inserted = value; calls.writes.push([table, "insert", value]); return query; };
      query.then = (resolve, reject) => Promise.resolve({ data: null, error: null }).then(resolve, reject);
      query.selectAfterWrite = () => ({ maybeSingle: async () => ({ data: { id: proposalId }, error: null }) });
      return query;
    },
  };
  const dependencies = {
    app,
    supabaseAdmin: db,
    authenticate,
    superAdminOnly,
    rateLimit: (config) => { calls.rateLimits.push(config); return { config }; },
    z: {
      object: () => ({ safeParse: (value) => ({ success: true, data: value }), strict() { return this; } }),
      enum: () => ({}),
      literal: () => ({}),
      string: () => ({ trim() { return this; }, min() { return this; }, max() { return this; } }),
    },
    validateBody: (_schema, req, res) => {
      if (!req.body || req.body.termsAccepted !== true && !req.body.stage) { res.status(400).json({ error: "Invalid body" }); return null; }
      return req.body;
    },
    uuidSchema: { safeParse: (value) => ({ success: /^[0-9a-f-]{36}$/i.test(value) }) },
    emailSchema: { safeParse: (value) => ({ success: /^[^@]+@[^@]+\.[^@]+$/.test(value) }) },
    getProfileForUser: async () => ({ role: "sales" }),
    canManageLeadInbox: () => true,
    getClientIp: () => "127.0.0.1",
    publicAppUrl: () => "https://app.example.test",
    getStripe: async () => { calls.stripe += 1; throw new Error("Stripe should not be called in this test"); },
    getPilotRelease: async () => { calls.releases += 1; return { enabled: true, approvedAt: "release-1" }; },
    previewClaimSecret: () => secret,
    getMinimumTermMonths: ({ minimumTermMonths }) => minimumTermMonths || 0,
    resolveOtcWaiver: async () => null,
    commercialTermsVersion: "test-v1",
    policy: {
      proposalExpired: () => false,
      proposalCharge: () => ({ currency: "usd", monthlyMinor: 4900, setupMinor: 9900, term: 1 }),
      quoteSignature: () => "signed-quote",
      approvedPilot: () => true,
      proposalCanShare: () => true,
      proposalPaymentMatches: () => true,
      nextPilotStage: () => false,
    },
    ...overrides,
  };
  registerProposalRoutes(dependencies);
  return { routes, calls, dependencies, proposal };
}

async function invoke(handler, req = {}) {
  const result = response();
  await handler(req, result.res);
  return result.out;
}

test("proposal domain registers the approval, fulfilment, checkout, public read and acceptance routes", () => {
  const { routes, dependencies, calls } = harness();
  assert.deepEqual(routes.map(({ method, path }) => `${method} ${path}`), [
    "POST /api/admin/proposals/:proposalId/approve-pilot",
    "POST /api/admin/proposals/:proposalId/fulfilment",
    "POST /api/admin/proposals/:proposalId/create-checkout",
    "GET /api/public/proposals/:token",
    "POST /api/public/proposals/:token/accept",
  ]);
  assert.equal(routes[0].handlers[0], dependencies.authenticate);
  assert.equal(routes[0].handlers[1], dependencies.superAdminOnly);
  assert.equal(routes[1].handlers[1], dependencies.superAdminOnly);
  assert.equal(calls.rateLimits[0].keyPrefix, "public-proposal");
  assert.equal(calls.rateLimits[1].keyPrefix, "public-proposal-accept");
});

test("pilot approval requires explicit confirmation before reading proposal data", async () => {
  const { routes, calls } = harness();
  const result = await invoke(routes[0].handlers.at(-1), { params: { proposalId }, body: { confirm: false }, user: { id: "admin-1" } });
  assert.equal(result.statusCode, 400);
  assert.deepEqual(result.payload, { error: "Explicit approval required" });
  assert.equal(calls.reads.length, 0);
  assert.equal(calls.writes.length, 0);
});

test("invalid public proposal token is rejected before database access", async () => {
  const { routes, calls } = harness();
  const result = await invoke(routes[3].handlers.at(-1), { params: { token: "bad-token" }, get: () => "test-agent" });
  assert.equal(result.statusCode, 400);
  assert.deepEqual(result.payload, { error: "Invalid proposal link" });
  assert.equal(calls.reads.length, 0);
});

test("public proposal view is no-store and returns an explicit customer-safe projection", async () => {
  const { routes, calls } = harness();
  const result = await invoke(routes[3].handlers.at(-1), { params: { token: proposalId }, get: () => "test-agent" });
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.equal(result.payload.proposal.id, proposalId);
  assert.equal(result.payload.proposal.leads.name, "Customer");
  assert.equal("email" in result.payload.proposal.leads, false);
  assert.equal("internal_secret" in result.payload.proposal, false);
  assert.equal(result.payload.proposal.view_count, 2);
  assert.equal(calls.writes.length, 0);
});

test("public acceptance rejects a different recipient email without changing the quote", async () => {
  const { routes, calls } = harness();
  const result = await invoke(routes[4].handlers.at(-1), {
    params: { token: proposalId },
    body: { email: "different@example.com", termsAccepted: true },
  });
  assert.equal(result.statusCode, 403);
  assert.deepEqual(result.payload, { error: "Use the email address that received this proposal." });
  assert.equal(calls.writes.length, 0);
  assert.equal(calls.stripe, 0);
});

test("sales checkout creation denies unauthorized profiles before proposal reads or Stripe access", async () => {
  const { routes, calls } = harness({ canManageLeadInbox: () => false });
  const result = await invoke(routes[2].handlers.at(-1), { params: { proposalId }, user: { id: "inactive-user" } });
  assert.equal(result.statusCode, 403);
  assert.deepEqual(result.payload, { error: "Sales access required" });
  assert.equal(calls.reads.length, 0);
  assert.equal(calls.stripe, 0);
});

test("pilot fulfilment rejects an invalid state transition before checking payment", async () => {
  const { routes, calls } = harness({
    validateBody: (_schema, req) => req.body,
  });
  const result = await invoke(routes[1].handlers.at(-1), { params: { proposalId }, body: { stage: "closed", evidence: "Reviewed completion evidence" }, user: { id: "admin-1" } });
  assert.equal(result.statusCode, 409);
  assert.deepEqual(result.payload, { error: "Invalid pilot fulfilment transition" });
  assert.equal(calls.stripe, 0);
});

test("accepted proposal reuses an existing open Stripe session instead of creating another charge", async () => {
  const reads = [];
  const writes = [];
  const events = [];
  const stripeCalls = [];
  const pricing = { currency: "USD", recurring_config_status: "live", recurring_monthly_price: 49, recurring_setup_fee: 99, minimum_term_months: 1 };
  const acceptedProposal = {
    id: proposalId,
    status: "Accepted",
    accepted_email: "customer@example.com",
    proposal_token: proposalId,
    package_name: "Managed Website",
    expires_at: "2027-06-30",
    business_id: "business-1",
    lead_id: "lead-1",
    checkout_url: "https://legacy.example/link",
    config: {
      commercialProductSlug: "managed-website",
      currency: "USD",
      commitmentMonths: 1,
      acceptance: { termsAcceptedAt: "2026-12-02T00:00:00.000Z", quoteSignature: "signed-quote" },
      checkoutSessionId: "cs-open",
    },
    leads: { email: "customer@example.com" },
  };
  const queryDb = {
    from(table) {
      const query = { table, columns: "" };
      query.select = (columns) => { query.columns = columns; return query; };
      query.eq = (...args) => { reads.push([table, "eq", ...args]); return query; };
      query.maybeSingle = async () => {
        if (table === "commercial_products") return { data: { slug: "managed-website", entitlement_plan_slug: "managed-website", commercial_market_prices: pricing }, error: null };
        if (table === "businesses") return { data: { stripe_subscription_id: null, subscription_status: "incomplete" }, error: null };
        return { data: acceptedProposal, error: null };
      };
      query.single = async () => ({ data: acceptedProposal, error: null });
      query.update = (value) => { writes.push([table, "update", value]); return query; };
      query.insert = (value) => { events.push([table, value]); return query; };
      query.then = (resolve, reject) => Promise.resolve({ data: null, error: null }).then(resolve, reject);
      return query;
    },
  };
  const { routes } = harness({
    supabaseAdmin: queryDb,
    getProfileForUser: async () => ({ role: "sales" }),
    canManageLeadInbox: () => true,
    getMinimumTermMonths: ({ minimumTermMonths }) => minimumTermMonths,
    getStripe: async () => ({ checkout: { sessions: {
      retrieve: async (id) => { stripeCalls.push(["retrieve", id]); return { status: "open", url: "https://checkout.stripe.com/cs-open" }; },
      create: async () => { stripeCalls.push(["create"]); throw new Error("must reuse the open session"); },
    } } }),
  });

  acceptedProposal.proposal_token = null;
  const missing = await invoke(routes[2].handlers.at(-1), { params: { proposalId }, user: { id: "sales-1" } });
  assert.equal(missing.statusCode, 409);
  assert.deepEqual(stripeCalls, []);
  acceptedProposal.proposal_token = proposalId;
  const result = await invoke(routes[2].handlers.at(-1), { params: { proposalId }, user: { id: "sales-1" } });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.payload, { checkoutUrl: "https://checkout.stripe.com/cs-open", reused: true });
  assert.deepEqual(stripeCalls, [["retrieve", "cs-open"]]);
  assert.equal(writes.length, 0);
  assert.equal(events.length, 0);
});
