import assert from "node:assert/strict";
import test from "node:test";
import {
  isGoogleBusinessAccountName,
  isGoogleBusinessLocationName,
  safeGoogleBusinessLocation,
} from "../server/seo/googleBusinessProfile.js";

test("Google Business Profile resource names are strictly validated", () => {
  assert.equal(isGoogleBusinessAccountName("accounts/123456"), true);
  assert.equal(isGoogleBusinessAccountName("accounts/123/locations/456"), false);
  assert.equal(isGoogleBusinessAccountName("https://example.com"), false);
  assert.equal(isGoogleBusinessLocationName("locations/987654"), true);
  assert.equal(isGoogleBusinessLocationName("accounts/123/locations/456"), false);
  assert.equal(isGoogleBusinessLocationName("../locations/456"), false);
});

test("location response is normalized to the supported display fields", () => {
  const result = safeGoogleBusinessLocation({
    name: "locations/123",
    title: "Example Business",
    websiteUri: "https://example.com",
    storefrontAddress: { locality: "Kuala Lumpur" },
    unexpectedPrivateField: "must not be returned",
  });
  assert.equal(result.title, "Example Business");
  assert.equal(result.websiteUri, "https://example.com");
  assert.equal("unexpectedPrivateField" in result, false);
});
