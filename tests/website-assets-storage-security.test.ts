import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261227000400_restrict_direct_website_asset_writes.sql", import.meta.url), "utf8");
const routes = readFileSync(new URL("../server/adminContractRoutes.ts", import.meta.url), "utf8");
const uploader = readFileSync(new URL("../src/components/ImageUpload.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/components/SuperAdminDashboard.tsx", import.meta.url), "utf8");

test("raw client writes to the public website-assets bucket are blocked while public reads remain unaffected", () => {
  assert.match(migration, /AS RESTRICTIVE[\\s\\S]*FOR INSERT[\\s\\S]*bucket_id <> 'website-assets'/);
  assert.match(migration, /FOR UPDATE[\\s\\S]*bucket_id <> 'website-assets'/);
  assert.match(migration, /FOR DELETE[\\s\\S]*bucket_id <> 'website-assets'/);
  assert.doesNotMatch(migration, /FOR SELECT/);
});

test("website asset upload tokens are issued only by the authenticated Super Admin endpoint", () => {
  assert.ok(routes.includes('app.post("/api/admin/assets/upload", authenticate, superAdminOnly'));
  assert.ok(routes.includes("createSignedUploadUrl"));
  assert.ok(routes.includes('max(5 * 1024 * 1024)'));
  assert.ok(routes.includes('"image/webp"'));
});

test("browser website-assets uploads use signed upload tokens instead of direct object writes", () => {
  const signedBranch = uploader.split('if (bucket === "website-assets") {')[1]?.split("} else {")[0] || "";
  assert.ok(signedBranch.includes("/api/admin/assets/upload"));
  assert.ok(signedBranch.includes("uploadToSignedUrl"));
  assert.equal(signedBranch.includes(".upload("), false);
});

test("internal note fetch failures fail closed rather than silently blanking notes", () => {
  assert.ok(dashboard.includes("Internal business notes could not be loaded"));
  assert.ok(dashboard.includes('internalNotesResult.status === "rejected"'));
});
