import assert from "node:assert/strict";
import test from "node:test";
import { createDashboardRefresh } from "../src/lib/dashboardRefresh.ts";

const tick = () => new Promise<void>(resolve => setTimeout(resolve, 15));
test("dashboard refresh coalesces bursts and never overlaps in-flight requests", async () => {
  const calls: boolean[] = [];
  const release: Array<() => void> = [];
  const refresh = createDashboardRefresh(initial => {
    calls.push(initial);
    return new Promise<void>(resolve => release.push(resolve));
  }, 1);
  try {
    refresh.start();
    await tick();
    for (let i=0;i<50;i++) refresh.request();
    await tick();
    assert.deepEqual(calls, [true]);
    release.shift()!();
    await tick();
    assert.deepEqual(calls, [true,false]);
    release.shift()!();
    await tick();
    assert.deepEqual(calls, [true,false]);
  } finally { refresh.dispose(); release.forEach(done => done()); }
});
test("dashboard refresh disposal cancels pending work and ignores late events", async () => {
  let calls = 0;
  const refresh = createDashboardRefresh(async () => { calls++; }, 1);
  refresh.request();
  refresh.dispose();
  refresh.request();
  await tick();
  assert.equal(calls,0);
});
test("dashboard refresh recovers from rejection", async () => {
  let calls = 0;
  const refresh = createDashboardRefresh(async () => { calls++; if(calls===1) throw Error("temporary"); },1);
  try {
    refresh.start();
    await tick();
    refresh.request();
    await tick();
    assert.equal(calls,2);
  } finally { refresh.dispose(); }
});
