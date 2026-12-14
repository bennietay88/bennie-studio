type Dependencies = { supabaseAdmin: any; rateLimit: any };

const PUBLIC_PLATFORM_KEYS = [
  "name", "salesPageTitle", "maintenanceMode", "maintenanceMessage", "maintenanceTitle", "estimatedDowntime",
  "supportEmail", "supportPhone", "companyName", "companyRegistrationNumber", "businessAddress", "gaMeasurementId", "metaPixelId", "salesWhatsappAriaLabel", "salesWhatsappEnabled",
  "salesWhatsappLink", "salesWhatsappMessage", "salesCookieBannerEnabled", "trackingScriptsHeader", "trackingScriptsFooter",
  "publicProofTestimonialIds",
] as const;

export function registerPublicSiteConfigRoutes(app: import("express").Express, { supabaseAdmin, rateLimit }: Dependencies) {
  app.get("/api/public/site-config", rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "public-site-config" }), async (req: any, res: any) => {
    if (process.env.E2E_TEST === "true") return res.json({ platform: {}, landingPage: null, policies: [], posts: [] });
    const [
      { data: settingsRows, error: settingsError },
      { data: postRows, error: postsError },
    ] = await Promise.all([
      supabaseAdmin.from("settings").select("id,content").in("id", ["platform", "platform_policies", "landing_page"]),
      supabaseAdmin.from("posts").select("*").eq("is_platform_post", true).eq("status", "published").order("created_at", { ascending: false }).limit(3),
    ]);
    if (settingsError) return res.status(500).json({ error: "Public site settings are unavailable" });

    const settings = new Map<string, any>((settingsRows || []).map((row: any) => [row.id, row.content || {}]));
    const platform = settings.get("platform") || {};
    const publicPlatform: Record<string, unknown> = Object.fromEntries(
      PUBLIC_PLATFORM_KEYS.filter((key) => platform[key] !== undefined).map((key) => [key, platform[key]]),
    );
    const landingPage = settings.get("landing_page") || null;
    if (publicPlatform.publicProofTestimonialIds === undefined && Array.isArray(landingPage?.publicProofTestimonialIds)) {
      publicPlatform.publicProofTestimonialIds = landingPage.publicProofTestimonialIds;
    }
    const policies = Array.isArray(settings.get("platform_policies")?.policies)
      ? settings.get("platform_policies").policies.filter((policy: any) => policy?.status === "published")
      : [];

    // The allowlisted platform configuration is global and anonymous. Keep the
    // maintenance switch fresh, do not cache partial responses, and never share
    // a response requested with authorization. No customer content is cached.
    if (!postsError && !req.headers?.authorization) {
      res.setHeader("Cache-Control", "public, max-age=30");
      res.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=30");
    } else {
      res.setHeader("Cache-Control", "private, no-store");
    }
    return res.json({
      platform: publicPlatform,
      landingPage,
      policies,
      posts: !postsError && Array.isArray(postRows) ? postRows : [],
    });
  });
}
