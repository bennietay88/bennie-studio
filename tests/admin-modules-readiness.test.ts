import test from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_MODULES,
  DEFAULT_ADMIN_MODULE_VISIBILITY,
} from "../src/constants/adminModules";

test("all configured Super Admin modules have graduated from Build later", () => {
  const deferred = ADMIN_MODULES.filter((module) => module.priority === "later");
  assert.deepEqual(deferred, []);
});

test("formerly deferred modules are visible by default once built", () => {
  for (const moduleId of [
    "growth_operations",
    "operations_control",
    "blog_cms",
    "local_seo",
    "partners_affiliates",
    "ecosystem_architect",
  ]) {
    assert.equal(DEFAULT_ADMIN_MODULE_VISIBILITY[moduleId], true, `${moduleId} should be visible by default`);
  }
});


test("email templates has its own sales route with access control and sidebar entry", async () => {
  const {readFileSync} = await import("node:fs");
  const {ADMIN_TAB_PERMISSIONS} = await import("../src/constants/staffPermissions");
  const sidebar=readFileSync("src/components/Sidebar.tsx","utf8");
  const dashboard=readFileSync("src/components/SuperAdminDashboard.tsx","utf8");
  assert.equal(ADMIN_TAB_PERMISSIONS.email_templates,"sales");
  assert.ok(sidebar.includes('to: "/admin/email_templates", icon: Mail, label: "Email Templates"'));
  assert.ok(dashboard.includes('activeTab === "email_templates"'));
  assert.ok(dashboard.includes('if (last === "email_templates") return "email_templates"'));
});
