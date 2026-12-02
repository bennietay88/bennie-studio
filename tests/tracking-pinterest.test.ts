import assert from "node:assert/strict";
import test from "node:test";
import { trackPinterestPageVisit } from "../src/lib/pinterestTracking.ts";

test("Pinterest does not load or send an event until marketing consent is granted", () => {
  const runtime = globalThis as any;
  const previousWindow = runtime.window;
  const previousDocument = runtime.document;
  let insertedScripts = 0;
  const fakeWindow: any = {
    location: { hostname: "app.bennietay.com", pathname: "/pricing" },
  };
  const firstScript = { parentNode: { insertBefore: () => { insertedScripts += 1; } } };
  runtime.window = fakeWindow;
  runtime.document = {
    referrer: "",
    createElement: () => ({ async: false, src: "" }),
    getElementsByTagName: () => [firstScript],
  };

  try {
    trackPinterestPageVisit("/pricing", false);
    assert.equal(insertedScripts, 0);
    assert.equal(fakeWindow.pintrk, undefined);

    trackPinterestPageVisit("/pricing", true);
    assert.equal(insertedScripts, 1);
    assert.ok(fakeWindow.pintrk);
    const trackedEvents = fakeWindow.pintrk.queue.filter((entry: unknown[]) => entry[0] === "track");
    assert.equal(trackedEvents.length, 1);
  } finally {
    if (previousWindow === undefined) delete runtime.window;
    else runtime.window = previousWindow;
    if (previousDocument === undefined) delete runtime.document;
    else runtime.document = previousDocument;
  }
});
