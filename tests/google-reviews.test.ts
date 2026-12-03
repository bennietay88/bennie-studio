import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const types = readFileSync("src/types.ts", "utf8");
const templates = readFileSync("src/constants/sectionTemplates.ts", "utf8");
const renderer = readFileSync("src/components/WebsiteRenderer.tsx", "utf8");
const editor = readFileSync("src/components/WebsiteEditor.tsx", "utf8");
const api = readFileSync("api/index.ts", "utf8");
const routes = readFileSync("server/googlePlacesRoutes.ts", "utf8");
const placesService = readFileSync("server/googlePlaces.ts", "utf8");

import { fetchGooglePlaceDetails, searchGooglePlaces } from "../server/googlePlaces.js";

test("google reviews is a native website section", () => {
  assert.match(types, /\| "google_reviews"/);
  assert.match(templates, /google_reviews:/);
  assert.match(templates, /featureId: "review_management"/);
  assert.match(renderer, /case "google_reviews"/);
});

test("google reviews can be connected from the website editor", () => {
  assert.match(editor, /GoogleReviewsEditor/);
  assert.match(editor, /\/api\/admin\/google-places\/search/);
  assert.match(editor, /placeId/);
});

test("google places key stays on the server", () => {
  assert.match(placesService, /env\.GOOGLE_PLACES_API_KEY/);
  assert.doesNotMatch(renderer, /GOOGLE_PLACES_API_KEY/);
  assert.doesNotMatch(editor, /GOOGLE_PLACES_API_KEY/);
});

test("public review feed only resolves a configured published section", () => {
  assert.match(api, /registerGooglePlacesRoutes\(/);
  assert.match(routes, /"\/api\/public\/google-reviews"/);
  assert.match(routes, /\.eq\("status", "published"\)/);
  assert.match(routes, /candidate\?\.type === "google_reviews"/);
  assert.match(placesService, /X-Goog-FieldMask/);
});


test("google reviews stays implemented but hidden from the current launch editor", () => {
  assert.match(editor, /type !== "google_reviews"/);
  assert.match(renderer, /case "google_reviews"/);
  assert.match(routes, /"\/api\/public\/google-reviews"/);
});

test("Google Places detail lookup validates IDs and normalizes a bounded review list", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    calls += 1;
    assert.equal(new Headers(init?.headers).get("X-Goog-Api-Key"), "server-secret");
    return new Response(JSON.stringify({
      id: "ChIJ1234567890",
      displayName: { text: "Bennie Cafe" },
      reviews: Array.from({ length: 7 }, (_, index) => ({
        name: `places/review-${index}`,
        authorAttribution: { displayName: `Guest ${index}` },
        rating: 5,
        text: { text: ` Review ${index} ` },
      })),
    }), { status: 200 });
  };

  await assert.rejects(
    fetchGooglePlaceDetails("bad", { GOOGLE_PLACES_API_KEY: "server-secret" }, fetcher),
    { message: "INVALID_GOOGLE_PLACE_ID" },
  );
  assert.equal(calls, 0);
  const place = await fetchGooglePlaceDetails(
    "ChIJ1234567890",
    { GOOGLE_PLACES_API_KEY: "server-secret" },
    fetcher,
  );
  assert.equal(calls, 1);
  assert.equal(place.displayName, "Bennie Cafe");
  assert.equal(place.reviews.length, 5);
  assert.equal(place.reviews[0].text, "Review 0");
});

test("Google Places search bounds results and reports provider failures", async (t) => {
  const log = t.mock.method(console, "warn", () => {});
  let requestBody = "";
  const fetcher: typeof fetch = async (_input, init) => {
    requestBody = String(init?.body || "");
    return new Response(JSON.stringify({
      places: Array.from({ length: 7 }, (_, index) => ({ id: `place-id-${index}`, displayName: `Place ${index}` })),
    }), { status: 200 });
  };
  const places = await searchGooglePlaces("Bennie Cafe", { GOOGLE_MAPS_API_KEY: "server-secret" }, fetcher);
  assert.equal(JSON.parse(requestBody).textQuery, "Bennie Cafe");
  assert.equal(places.length, 5);

  await assert.rejects(searchGooglePlaces("Cafe", {}), { message: "GOOGLE_PLACES_NOT_CONFIGURED" });
  await assert.rejects(
    searchGooglePlaces("Cafe", { GOOGLE_PLACES_API_KEY: "server-secret" }, async () => new Response("{}", { status: 503 })),
    { message: "GOOGLE_PLACES_SEARCH_FAILED" },
  );
  assert.equal(log.mock.callCount(), 1);
  const event = JSON.parse(String(log.mock.calls[0].arguments[0]));
  assert.equal(event.level, "warn");
  assert.equal(event.message, "google_places_search_failed");
  assert.equal(event.status, 503);
});
