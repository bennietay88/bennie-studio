import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261227000400_restrict_direct_website_asset_writes.sql", import.meta.url), "utf8");
const routes = readFileSync(new URL("../server/adminContractRoutes.ts", import.meta.url), "utf8");
const uploader = readFileSync(new URL("../src/components/ImageUpload.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/components/SuperAdminDashboard.tsx", import.meta.url), "utf8");

test("raw client writes to the public website-assets bucket are blocked while public reads remain unaffected", () => {
  assert.match(migration, /AS RESTRICTIVE[\s\S]*FOR INSERT[\s\S]*bucket_id <> 'website-assets'/);
  assert.match(migration, /FOR UPDATE[\s\S]*bucket_id <> 'website-assets'/);
  assert.match(migration, /FOR DELETE[\s\S]*bucket_id <> 'website-assets'/);
  assert.doesNotMatch(migration, /FOR SELECT/);
});

test("website asset upload tokens are issued only by the authenticated Super Admin endpoint", () => {
  assert.match(routes, /\\/api\\/admin\\/assets\\/upload", authenticate, superAdminOnly/);
  assert.match(routes, /createSignedUploadUrl/);
  assert.match(routes, /max\\(5 \\* 1024 \\* 1024\\)/);
  assert.match(routes, /image\\/webp/);
});

test("browser website-assets uploads use signed upload tokens instead of direct object writes", () => {
  assert.match(uploader, /\\/api\\/admin\\/assets\\/upload/);
  assert.match(uploader, /uploadToSignedUrl/);
  assert.doesNotMatch(uploader, /\\.from\\(bucket\\)\\s*\\.upload\\(/);
});

test("internal note fetch failures fail closed rather than silently blanking notes", () => {
  assert.match(dashboard, /Internal business notes could not be loaded/);
  assert.match(dashboard, /internalNotesResult\\.status === "rejected"/);
});
