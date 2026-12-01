import crypto from "node:crypto";
import { structuredLog } from "./observability.js";

export const normalizeGooglePlace = (place: any) => ({
  id: String(place?.id || ""),
  placeId: String(place?.id || ""),
  displayName: String(place?.displayName?.text || place?.displayName || ""),
  formattedAddress: String(place?.formattedAddress || "") || null,
  rating: Number.isFinite(Number(place?.rating)) ? Number(place.rating) : null,
  userRatingCount: Number.isFinite(Number(place?.userRatingCount)) ? Number(place.userRatingCount) : null,
  googleMapsUri: String(place?.googleMapsUri || "") || null,
  reviews: Array.isArray(place?.reviews)
    ? place.reviews.slice(0, 5).map((review: any) => ({
        id: String(review?.name || review?.publishTime || crypto.randomUUID()),
        authorName: String(review?.authorAttribution?.displayName || "Google reviewer"),
        authorUri: String(review?.authorAttribution?.uri || "") || null,
        authorPhotoUri: String(review?.authorAttribution?.photoUri || "") || null,
        rating: Number.isFinite(Number(review?.rating)) ? Number(review.rating) : 0,
        text: String(review?.text?.text || review?.originalText?.text || "").trim(),
        relativeTime: String(review?.relativePublishTimeDescription || "") || null,
        publishTime: String(review?.publishTime || "") || null,
      }))
    : [],
});

const googlePlacesApiKey = (env: NodeJS.ProcessEnv) =>
  String(env.GOOGLE_PLACES_API_KEY || env.GOOGLE_MAPS_API_KEY || "").trim();

export async function fetchGooglePlaceDetails(
  placeId: string,
  env: NodeJS.ProcessEnv = process.env,
  fetcher: typeof fetch = fetch,
) {
  const apiKey = googlePlacesApiKey(env);
  if (!apiKey) throw new Error("GOOGLE_PLACES_NOT_CONFIGURED");
  const normalizedPlaceId = String(placeId || "").trim();
  if (!/^[A-Za-z0-9_\-:.]{10,300}$/.test(normalizedPlaceId)) {
    throw new Error("INVALID_GOOGLE_PLACE_ID");
  }

  const response = await fetcher(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(normalizedPlaceId)}`,
    {
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "id,displayName,formattedAddress,rating,userRatingCount,reviews,googleMapsUri",
      },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) {
    structuredLog("warn", "google_places_details_failed", { status: response.status });
    throw new Error("GOOGLE_PLACES_FETCH_FAILED");
  }
  return normalizeGooglePlace(await response.json());
}

export async function searchGooglePlaces(
  textQuery: string,
  env: NodeJS.ProcessEnv = process.env,
  fetcher: typeof fetch = fetch,
) {
  const apiKey = googlePlacesApiKey(env);
  if (!apiKey) throw new Error("GOOGLE_PLACES_NOT_CONFIGURED");
  const response = await fetcher("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.googleMapsUri",
    },
    body: JSON.stringify({ textQuery, maxResultCount: 5 }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    structuredLog("warn", "google_places_search_failed", { status: response.status });
    throw new Error("GOOGLE_PLACES_SEARCH_FAILED");
  }
  const payload = await response.json().catch(() => ({}));
  return Array.isArray(payload?.places)
    ? payload.places.slice(0, 5).map((place: any) => normalizeGooglePlace(place))
    : [];
}
