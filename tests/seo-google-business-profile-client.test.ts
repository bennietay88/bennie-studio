import assert from "node:assert/strict";
import test from "node:test";
import {
  isGoogleBusinessAccountName,
  isGoogleBusinessLocationName,
  isGoogleBusinessProfileTokenActive,
  normalizeGoogleBusinessProfileLocation,
} from "../src/modules/seo/googleBusinessProfileClient.js";

test("online-only token expiry is checked before using the current session", () => {
  assert.equal(isGoogleBusinessProfileTokenActive(2_000_000, 1_000_000), true);
  assert.equal(isGoogleBusinessProfileTokenActive(1_020_000, 1_000_000), false);
});

test("Business Profile resource names are validated before API requests", () => {
  assert.equal(isGoogleBusinessAccountName("accounts/123456"), true);
  assert.equal(isGoogleBusinessAccountName("accounts/123/locations/456"), false);
  assert.equal(isGoogleBusinessLocationName("locations/987654"), true);
  assert.equal(isGoogleBusinessLocationName("../locations/456"), false);
});

test("browser location normalization returns only supported fields", () => {
  const location = normalizeGoogleBusinessProfileLocation({
    name: "locations/123",
    title: "Example Business",
    websiteUri: "https://example.com",
    storefrontAddress: { locality: "Kuala Lumpur" },
    internalMetadata: "must not leak",
  });
  assert.equal(location.title, "Example Business");
  assert.equal(location.websiteUri, "https://example.com");
  assert.equal("internalMetadata" in location, false);
});
