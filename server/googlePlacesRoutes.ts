import type { Express } from "express";
import { z } from "zod";
import { fetchGooglePlaceDetails, searchGooglePlaces } from "./googlePlaces.js";
import { structuredLog } from "./observability.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  validateBody: (schema: z.ZodTypeAny, req: any, res: any) => any;
  uuidSchema: z.ZodTypeAny;
  supabaseAdmin: any;
  getClientIp: (req: any) => string;
};

export function registerGooglePlacesRoutes({
  app,
  authenticate,
  rateLimit,
  validateBody,
  uuidSchema,
  supabaseAdmin,
  getClientIp,
}: Dependencies) {
  app.post(
    "/api/admin/google-places/search",
    authenticate,
    rateLimit({
      windowMs: 60 * 1000,
      max: 30,
      keyPrefix: "admin-google-places-search",
      key: (req: any) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({ query: z.string().trim().min(3).max(200) }), req, res);
      if (!body) return;
      try {
        const places = await searchGooglePlaces(body.query);
        res.setHeader("Cache-Control", "no-store");
        return res.json({ places });
      } catch (error: any) {
        const message = error?.message === "GOOGLE_PLACES_NOT_CONFIGURED"
          ? "Google Reviews is not configured yet. Add GOOGLE_PLACES_API_KEY in Vercel."
          : "Google Business search is temporarily unavailable.";
        return res.status(error?.message === "GOOGLE_PLACES_NOT_CONFIGURED" ? 503 : 502).json({ error: message });
      }
    },
  );

  app.get(
    "/api/admin/google-places/details",
    authenticate,
    rateLimit({
      windowMs: 60 * 1000,
      max: 60,
      keyPrefix: "admin-google-places-details",
      key: (req: any) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      try {
        const placeId = String(req.query.placeId || "").trim();
        const place = await fetchGooglePlaceDetails(placeId);
        res.setHeader("Cache-Control", "no-store");
        return res.json({ place });
      } catch (error: any) {
        const message = error?.message === "GOOGLE_PLACES_NOT_CONFIGURED"
          ? "Google Reviews is not configured yet. Add GOOGLE_PLACES_API_KEY in Vercel."
          : error?.message === "INVALID_GOOGLE_PLACE_ID"
            ? "Choose a valid Google Business location."
            : "Google reviews are temporarily unavailable.";
        const status = error?.message === "GOOGLE_PLACES_NOT_CONFIGURED" ? 503
          : error?.message === "INVALID_GOOGLE_PLACE_ID" ? 400
          : 502;
        return res.status(status).json({ error: message });
      }
    },
  );

  app.get(
    "/api/public/google-reviews",
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "public-google-reviews" }),
    async (req: any, res: any) => {
      const websiteId = String(req.query.websiteId || "");
      const sectionId = String(req.query.sectionId || "");
      if (!uuidSchema.safeParse(websiteId).success || !uuidSchema.safeParse(sectionId).success) {
        return res.status(400).json({ error: "Invalid Google Reviews section." });
      }

      try {
        const { data: website, error } = await supabaseAdmin
          .from("websites")
          .select("id,status,pages")
          .eq("id", websiteId)
          .eq("status", "published")
          .maybeSingle();
        if (error) throw error;
        if (!website) return res.status(404).json({ error: "Published website not found." });

        const pages = Array.isArray(website.pages) ? website.pages : [];
        const section = pages
          .flatMap((page: any) => Array.isArray(page?.sections) ? page.sections : [])
          .find((candidate: any) => candidate?.id === sectionId && candidate?.type === "google_reviews");

        const placeId = String(section?.content?.placeId || "").trim();
        if (!section || section?.isVisible === false || section?.content?.enabled === false || !placeId) {
          return res.status(404).json({ error: "Google Reviews is not enabled for this website." });
        }

        const place = await fetchGooglePlaceDetails(placeId);
        res.setHeader("Cache-Control", "no-store");
        return res.json({ place });
      } catch (error: any) {
        if (error?.message === "GOOGLE_PLACES_NOT_CONFIGURED") {
          return res.status(503).json({ error: "Google Reviews is temporarily unavailable." });
        }
        structuredLog("warn", "public_google_reviews_failed", { websiteId, sectionId });
        return res.status(502).json({ error: "Google reviews are temporarily unavailable." });
      }
    },
  );
}
