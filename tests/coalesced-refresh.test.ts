import assert from "node:assert/strict";
import test from "node:test";
import { createCoalescedRefresh } from "../src/lib/coalescedRefresh.js";

function scheduler() {
  const tasks: Array<{ callback: () => void; cancelled: boolean }> = [];
  return {
    tasks,
    schedule(callback: () => void) {
      const task = { callback, cancelled: false };
      tasks.push(task);
      return () => { task.cancelled = true; };
    },
    async runNext() {
      const task = tasks.find(item => !item.cancelled);
      assert.ok(task, "expected a scheduled refresh");
      task.cancelled = true;
      task.callback();
      // Let the refresh promise and its finally handler settle. Two microtasks
      // were insufficient when a follow-up invalidation arrived immediately.
      await new Promise<void>(resolve => setImmediate(resolve));
    },
  };
}

test("coalesces a burst of realtime invalidations into one refresh", async () => {
  const clock = scheduler();
  let calls = 0;
  const controller = createCoalescedRefresh(async () => { calls += 1; }, () => true, clock.schedule);
  controller.notify();
  controller.notify();
  controller.notify();
  assert.equal(clock.tasks.filter(task => !task.cancelled).length, 1);
  await clock.runNext();
  assert.equal(calls, 1);
  controller.dispose();
});

test("events received during a request schedule only one follow-up", async () => {
  const clock = scheduler();
  let resolveRun!: () => void;
  let calls = 0;
  const controller = createCoalescedRefresh(
    () => {
      calls += 1;
      return new Promise<void>(resolve => { resolveRun = resolve; });
    },
    () => true,
    clock.schedule,
  );
  controller.notify();
  await clock.runNext();
  assert.equal(calls, 1);
  controller.notify();
  controller.notify();
  assert.equal(clock.tasks.filter(task => !task.cancelled).length, 0);
  resolveRun();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(clock.tasks.filter(task => !task.cancelled).length, 1);
  await clock.runNext();
  assert.equal(calls, 2);
  resolveRun();
  await new Promise<void>(resolve => setImmediate(resolve));
  controller.dispose();
});

test("hidden tabs defer work until visible and disposal cancels pending work", async () => {
  const clock = scheduler();
  let visible = false;
  let calls = 0;
  const controller = createCoalescedRefresh(async () => { calls += 1; }, () => visible, clock.schedule);
  controller.notify();
  assert.equal(clock.tasks.length, 0);
  visible = true;
  controller.visibilityChanged();
  await clock.runNext();
  assert.equal(calls, 1);
  controller.notify();
  assert.equal(clock.tasks.filter(task => !task.cancelled).length, 1);
  controller.dispose();
  assert.equal(clock.tasks.filter(task => !task.cancelled).length, 0);
});
