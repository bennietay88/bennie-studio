import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerCustomerAccountDeletionRoutes } from "../server/customerAccountDeletionRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000002";

function setup(options: { businessId?: string | null; ownerId?: string | null; subscriptionStatus?: string | null; businessStatus?: string | null; profileDeleteError?: any; businessDeleteError?: any; deleteUserError?: any; preparationPending?: boolean } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const operations: Array<{ table: string; operation: string; filters: Array<[string, unknown]> }> = [];
  let profileReads = 0;
  let userDeletes = 0;
  const app = { delete(path: string, _auth: unknown, routeHandler: typeof handler) {
    assert.equal(path, "/api/account"); handler = routeHandler;
  } };
  const supabaseAdmin = {
    rpc: async (name:string,args:any) => { assert.equal(name,"prepare_customer_ai_account_deletion"); assert.equal(args.p_user_id,userId); return {data:{success:!options.preparationPending},error:null}; },
    from(table: string) {
      const query: any = { table, operation: "select", filters: [] };
      operations.push(query);
      query.select = () => query;
      query.eq = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
      query.order = () => query;
      query.limit = () => query;
      query.maybeSingle = async () => ({
        data: table === "businesses"
          ? { id: businessId, owner_id: options.ownerId === undefined ? userId : options.ownerId, subscription_status: options.businessStatus ?? "canceled" }
          : { status: options.subscriptionStatus ?? "canceled", renewal_state: "cancelled" },
        error: null,
      });
      query.delete = () => { query.operation = "delete"; return query; };
      query.then = (resolve: any, reject: any) => Promise.resolve({
        error: query.operation === "delete" && table === "profiles" ? options.profileDeleteError
          : query.operation === "delete" && table === "businesses" ? options.businessDeleteError
            : null,
      }).then(resolve, reject);
      return query;
    },
    auth: { admin: { deleteUser: async () => { userDeletes += 1; return { error: options.deleteUserError || null }; } } },
  };
  registerCustomerAccountDeletionRoutes({
    app, authenticate: "authenticated",
    getProfileForUser: async () => { profileReads += 1; return { business_id: options.businessId === undefined ? businessId : options.businessId }; },
    supabaseAdmin,
    subscriptionAllowsPermanentDeletion: (status) => status == null || ["canceled", "cancelled", "incomplete_expired"].includes(status.toLowerCase()),
    safeErrorMessage: (error) => error instanceof Error ? error.message : "",
  });
  assert.ok(handler);
  return { handler: handler!, operations, get profileReads() { return profileReads; }, get userDeletes() { return userDeletes; } };
}

async function invoke(handler: (req: any, res: any) => Promise<any>, confirmation = "DELETE") {
  const out: any = { statusCode: 200 };
  const res = {
    status(code: number) { out.statusCode = code; return this; },
    json(body: any) { out.body = body; return this; },
    send() { out.sent = true; return this; },
  };
  await handler({ user: { id: userId }, body: { confirmation } }, res);
  return out;
}

test("account deletion requires explicit confirmation before profile or database reads", async () => {
  const state = setup();
  const response = await invoke(state.handler, "no");
  assert.equal(response.statusCode, 400);
  assert.equal(state.profileReads, 0);
  assert.deepEqual(state.operations, []);
});

test("business owners with active billing cannot delete their tenant or account", async () => {
  const state = setup({ subscriptionStatus: "active", businessStatus: "active" });
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 409);
  assert.equal(state.userDeletes, 0);
  assert.equal(state.operations.some((call) => call.table === "businesses" && call.operation === "delete"), false);
  assert.equal(state.operations.some((call) => call.table === "profiles" && call.operation === "delete"), false);
});

test("deleting a member account never deletes the customer business", async () => {
  const state = setup({ ownerId: "another-owner" });
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 204);
  assert.equal(state.operations.some((call) => call.table === "businesses" && call.operation === "delete"), false);
  assert.equal(state.operations.some((call) => call.table === "profiles" && call.operation === "delete"), true);
  assert.equal(state.userDeletes, 1);
});

test("account without a business can be permanently deleted", async () => {
  const state = setup({ businessId: null });
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 204);
  assert.deepEqual(state.operations.map((call) => [call.table, call.operation]), [["profiles", "delete"]]);
  assert.equal(state.userDeletes, 1);
});

test("failed profile deletion stops before removing the authenticated user", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const state = setup({ businessId: null, profileDeleteError: new Error("profile delete failed") });
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 500);
  assert.equal(state.userDeletes, 0);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments[0], "[Account Deletion] Failed:");
  assert.match(String(log.mock.calls[0].arguments[1]), /profile delete failed/);
});

test("failed tenant deletion stops before deleting the account profile", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const state = setup({ businessDeleteError: new Error("tenant delete failed") });
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 500);
  assert.equal(state.operations.some((call) => call.table === "profiles" && call.operation === "delete"), false);
  assert.equal(state.userDeletes, 0);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments[0], "[Account Deletion] Failed:");
  assert.match(String(log.mock.calls[0].arguments[1]), /tenant delete failed/);
});

test("account deletion route is registered from the API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerCustomerAccountDeletionRoutes\(/);
});

test("pending AI settlement prevents tenant, profile and auth deletion",async()=>{const state=setup({preparationPending:true});const response=await invoke(state.handler);assert.equal(response.statusCode,409);assert.equal(state.userDeletes,0);assert.equal(state.operations.some(call=>call.operation==="delete"),false);});
