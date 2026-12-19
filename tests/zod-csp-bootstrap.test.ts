import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import "../src/lib/zodRuntime";

test("browser Zod bootstrap disables JIT probes under strict CSP",()=>{
  assert.equal(z.config().jitless,true);
  assert.equal(z.string().safeParse("valid").success,true);
  assert.equal(z.string().safeParse(42).success,false);
});
