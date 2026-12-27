import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261227000100_enforce_opt_in_mfa_rls.sql", import.meta.url), "utf8");

test("opt-in MFA adds restrictive AAL2 guards to existing public and storage RLS tables", () => {
  assert.match(migration, /n\.nspname in \('public', 'storage'\)/);
  assert.match(migration, /c\.relrowsecurity/);
  assert.match(migration, /as restrictive for all to authenticated/i);
  assert.match(migration, /auth\.mfa_factors/);
  assert.match(migration, /status = 'verified'/);
  assert.match(migration, /then array\['aal2'\]/);
  assert.match(migration, /else array\['aal1', 'aal2'\]/);
  assert.match(migration, /using \(%s\) with check \(%s\)/i);
});

test("opt-in MFA guard leaves anonymous and service-role access outside the policy", () => {
  assert.match(migration, /to authenticated/i);
  assert.doesNotMatch(migration, /to anon/i);
  assert.doesNotMatch(migration, /to service_role/i);
});
