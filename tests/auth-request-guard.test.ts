import assert from "node:assert/strict";
import test from "node:test";
import { createAuthRequestGuard } from "../src/lib/authRequestGuard.ts";

test("logout invalidates an outstanding profile request", () => {
  const guard = createAuthRequestGuard();
  guard.setUser("tenant-a-user");
  const pending = guard.begin("tenant-a-user")!;
  assert.equal(pending(), true);
  guard.setUser(null);
  assert.equal(pending(), false);
  assert.equal(guard.begin("tenant-a-user"), null);
});

test("switching accounts rejects late responses and stale refresh callbacks", () => {
  const guard = createAuthRequestGuard();
  guard.setUser("a");
  const previous = guard.begin("a")!;
  guard.setUser("b");
  const current = guard.begin("b")!;
  assert.equal(previous(), false);
  assert.equal(guard.begin("a"), null);
  assert.equal(current(), true);
});

test("newer requests win even for the same account, including a return to a previous account", () => {
  const guard = createAuthRequestGuard();
  guard.setUser("a");
  const first = guard.begin("a")!;
  assert.equal(guard.setUser("a"), false);
  const latest = guard.begin("a")!;
  assert.equal(first(), false);
  assert.equal(latest(), true);
  guard.setUser("b");
  guard.setUser("a");
  const returned = guard.begin("a")!;
  assert.equal(latest(), false);
  assert.equal(returned(), true);
  guard.invalidate();
  assert.equal(returned(), false);
});
