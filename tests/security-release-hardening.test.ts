import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261227000200_security_release_hardening.sql", import.meta.url), "utf8");
const rpcNames = [
  "archive_prospect",
  "list_archived_prospects",
  "permanently_delete_prospect",
  "restore_prospect",
  "soft_delete_prospect",
  "soft_delete_prospects",
];

test("prospect maintenance RPCs move their existing guarded implementations into an unexposed schema", () => {
  assert.match(migration, /CREATE SCHEMA IF NOT EXISTS app_rpc_impl/);
  assert.match(migration, /REVOKE ALL ON SCHEMA app_rpc_impl FROM PUBLIC, anon/);
  assert.match(migration, /REVOKE ALL ON FUNCTION app_rpc_impl\.%I\(%s\) FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION app_rpc_impl\.%I\(%s\) TO authenticated, service_role/);
  for (const name of rpcNames) assert.ok(migration.includes("'" + name + "'"), name);
  assert.match(migration, /v_count <> 6/);
});

test("public prospect RPCs retain signatures while becoming invoker wrappers", () => {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.%I\(%s\) RETURNS %s LANGUAGE sql/);
  assert.match(migration, /SECURITY INVOKER SET search_path =/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.%I\(%s\) FROM PUBLIC, anon/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.%I\(%s\) TO authenticated, service_role/);
  assert.match(migration, /pg_get_function_arguments/);
  assert.match(migration, /pg_get_function_identity_arguments/);
});

test("public website asset uploads are bounded to the media formats and size supported by backup/restore", () => {
  assert.match(migration, /file_size_limit = 5242880/);
  assert.match(migration, /image\/jpeg/);
  assert.match(migration, /image\/png/);
  assert.match(migration, /image\/webp/);
  assert.match(migration, /website-assets/);
  assert.match(migration, /v_count <> 1/);
});
