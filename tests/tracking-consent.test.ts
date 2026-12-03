import assert from "node:assert/strict";
import test from "node:test";
import {
  readSalesTrackingConsent,
  hasPlatformTrackingConsent,
  SALES_CONSENT_KEY,
  SALES_CONSENT_VERSION,
  setPlatformTrackingContext,
  shouldAllowOptionalTracking,
} from "../src/lib/trackingConsent.ts";

const consent = (analytics: boolean, marketing: boolean, version = SALES_CONSENT_VERSION) => ({
  analytics,
  marketing,
  version,
});

test("optional tracking is denied without a valid choice while the banner is enabled", () => {
  assert.equal(shouldAllowOptionalTracking("analytics", null), false);
  assert.equal(shouldAllowOptionalTracking("marketing", consent(true, true, "old-version")), false);
});

test("analytics and marketing consent are checked independently", () => {
  const saved = consent(true, false);
  assert.equal(shouldAllowOptionalTracking("analytics", saved), true);
  assert.equal(shouldAllowOptionalTracking("marketing", saved), false);
});

test("disabling the consent banner follows the configured platform policy", () => {
  assert.equal(shouldAllowOptionalTracking("analytics", null, false), true);
  assert.equal(shouldAllowOptionalTracking("marketing", null, false), true);
});

test("stored consent is parsed only when its version and category values are valid", () => {
  const values = new Map<string, string>([[SALES_CONSENT_KEY, JSON.stringify(consent(false, true))]]);
  const storage = { getItem: (key: string) => values.get(key) || null };
  assert.deepEqual(readSalesTrackingConsent(storage), consent(false, true));

  values.set(SALES_CONSENT_KEY, JSON.stringify({ ...consent(false, true), analytics: "yes" }));
  assert.equal(readSalesTrackingConsent(storage), null);
  values.set(SALES_CONSENT_KEY, JSON.stringify({ ...consent(false, false), marketing: "false" }));
  assert.equal(readSalesTrackingConsent(storage), null);
});

test("cleared stored consent overrides an older in-memory choice", () => {
  const runtime = globalThis as any;
  const previousWindow = runtime.window;
  setPlatformTrackingContext({ cookieBannerEnabled: true, consent: consent(true, true) });
  runtime.window = { localStorage: { getItem: () => null } };

  try {
    assert.equal(hasPlatformTrackingConsent("analytics"), false);
    assert.equal(hasPlatformTrackingConsent("marketing"), false);
  } finally {
    if (previousWindow === undefined) delete runtime.window;
    else runtime.window = previousWindow;
    setPlatformTrackingContext({ cookieBannerEnabled: true, consent: null });
  }
});

test("in-memory consent is used only when browser storage is unavailable", () => {
  const runtime = globalThis as any;
  const previousWindow = runtime.window;
  setPlatformTrackingContext({ cookieBannerEnabled: true, consent: consent(true, false) });
  runtime.window = {};

  try {
    assert.equal(hasPlatformTrackingConsent("analytics"), true);
    assert.equal(hasPlatformTrackingConsent("marketing"), false);
  } finally {
    if (previousWindow === undefined) delete runtime.window;
    else runtime.window = previousWindow;
    setPlatformTrackingContext({ cookieBannerEnabled: true, consent: null });
  }
});


test("malformed persisted JSON cannot resurrect an older in-memory permission", () => {
  const runtime = globalThis as any;
  const previousWindow = runtime.window;
  setPlatformTrackingContext({ cookieBannerEnabled: true, consent: consent(true, true) });
  runtime.window = { localStorage: { getItem: () => "{invalid" } };
  try {
    assert.equal(hasPlatformTrackingConsent("analytics"), false);
    assert.equal(hasPlatformTrackingConsent("marketing"), false);
  } finally {
    if (previousWindow === undefined) delete runtime.window;
    else runtime.window = previousWindow;
    setPlatformTrackingContext({ cookieBannerEnabled: true, consent: null });
  }
});
