import assert from "node:assert/strict";
import test from "node:test";
import { buildAffiliateClickPayload } from "../src/lib/publicTracking.js";

test("affiliate click payload is bounded and omits unavailable visitor IDs", () => {
  assert.deepEqual(buildAffiliateClickPayload({
    referralCode: "  REFERRAL-1  ",
    visitorId: null,
    sourceUrl: "https://app.bennietay.com/?ref=REFERRAL-1#top",
  }), {
    referralCode: "REFERRAL-1",
    visitorId: undefined,
    sourceUrl: "https://app.bennietay.com/",
  });
  assert.equal(buildAffiliateClickPayload({ referralCode: "   ", visitorId: "x", sourceUrl: "https://example.com" }), null);
  assert.equal(buildAffiliateClickPayload({ referralCode: "A".repeat(130), visitorId: "v".repeat(140), sourceUrl: "u".repeat(1200) })?.referralCode.length, 120);
  assert.equal(buildAffiliateClickPayload({ referralCode: "BUSINESS", visitorId: "v", sourceUrl: "https://example.com", businessId: "business-id" })?.businessId, "business-id");
});
