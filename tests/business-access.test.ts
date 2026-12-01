import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createBusinessAccess, handleProfileAccessError } from "../server/businessAccess.ts";

function accessFor(profile: Record<string, unknown>, calls = { businessReads: 0 }) {
  const supabase = {
    from(table: string) {
      let userId = "";
      let businessId = "";
      const query = {
        select() { return query; },
        eq(column: string, value: string) {
          if (column === "id") userId = value;
          if (column === "business_id") businessId = value;
          return query;
        },
        async single() {
          if (table === "profiles" && userId === profile.id) return { data: profile, error: null };
          if (table === "businesses") calls.businessReads++;
          if (table === "businesses" && businessId === "business-1") return { data: { id: businessId, owner_id: "owner-1" }, error: null };
          return { data: null, error: { message: "not found" } };
        },
      };
      return query;
    },
  } as never;
  return createBusinessAccess(supabase);
}

test("platform staff need an explicit permission for tenant access", async () => {
  const staffAccess = accessFor({ id: "staff-1", role: "platform_staff", business_id: null, staff_permissions: [], status: "active" });
  await assert.rejects(
    staffAccess.assertBusinessRoleAccess("staff-1", "business-1", { customerRoles: ["business_admin"], platformPermissions: ["delivery"] }),
    /FORBIDDEN_BUSINESS_ACCESS/,
  );

  const deliveryAccess = accessFor({ id: "staff-1", role: "platform_staff", business_id: null, staff_permissions: ["delivery"], status: "active" });
  const profile = await deliveryAccess.assertBusinessRoleAccess("staff-1", "business-1", { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
  assert.equal(profile.role, "platform_staff");
});

test("business access requires an explicitly active profile before reading tenant records", async () => {
  for (const status of ["inactive", "suspended", "terminated", "pending", null, undefined]) {
    const profile = { id: "owner-1", role: "business_admin", business_id: "business-1", status };
    const calls = { businessReads: 0 };
    const access = accessFor(profile, calls);
    await assert.rejects(access.assertBusinessAccess("owner-1", "business-1"), /ACCOUNT_DISABLED/, String(status));
    assert.equal(calls.businessReads, 0, `profile status ${String(status)} must be rejected before tenant reads`);
  }
});

test("shared profile access errors map to forbidden and ignore unrelated failures", () => {
  const response: { status?: number; body?: unknown } = {};
  const res = {
    status(status: number) { response.status = status; return this; },
    json(body: unknown) { response.body = body; return this; },
  };
  assert.ok(handleProfileAccessError(res, new Error("ACCOUNT_DISABLED")));
  assert.equal(response.status, 403);
  assert.deepEqual(response.body, { error: "Account access is disabled" });
  assert.equal(handleProfileAccessError(res, new Error("DATABASE_UNAVAILABLE")), null);
});

test("product checkout requires business membership or delivery-scoped staff access", async () => {
  const source = await readFile(new URL("../api/index.ts", import.meta.url), "utf8");
  const route = source.slice(source.indexOf('"/api/create-product-checkout"'), source.indexOf('"/api/create-product-checkout"') + 1800);
  assert.match(route, /assertBusinessRoleAccess\(req\.user\.id, businessId, \{[\s\S]*customerRoles: \["business_admin", "staff"\],[\s\S]*platformPermissions: \["delivery"\]/);
});
