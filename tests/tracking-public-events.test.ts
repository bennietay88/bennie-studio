import assert from "node:assert/strict";
import test from "node:test";
import { trackPublicEvent } from "../src/lib/publicTracking.ts";

test("platform analytics events are not transmitted without analytics consent", () => {
  const runtime = globalThis as any;
  const previousWindow = runtime.window;
  const previousFetch = runtime.fetch;
  let requests = 0;
  runtime.window = {
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => null },
    location: { pathname: "/pricing", search: "", origin: "https://app.bennietay.com" },
  };
  runtime.fetch = () => { requests += 1; return Promise.resolve(); };

  try {
    trackPublicEvent({ eventType: "pricing_view" });
    assert.equal(requests, 0);
  } finally {
    if (previousWindow === undefined) delete runtime.window;
    else runtime.window = previousWindow;
    if (previousFetch === undefined) delete runtime.fetch;
    else runtime.fetch = previousFetch;
  }
});
