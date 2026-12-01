import { z } from "zod";
import { validatePlatformSiteCms } from "./platformSiteCms.js";

type Dependencies = {
  supabaseAdmin: any;
  authenticate: any;
  superAdminOnly: any;
  rateLimit: any;
  validateBody: (schema: any, req: any, res: any) => any;
};

export function registerPlatformSiteCmsRoutes(app: import("express").Express, { supabaseAdmin, authenticate, superAdminOnly, rateLimit, validateBody }: Dependencies) {
  app.get("/api/public/platform-site-cms", rateLimit({ windowMs: 60 * 1000, max: 90, keyPrefix: "public-platform-site-cms" }), async (_req: any, res: any) => {
    if (process.env.E2E_TEST === "true") return res.json({ content: null });
    const { data, error } = await supabaseAdmin.from("settings").select("content").eq("id", "platform_site_cms").maybeSingle();
    if (error) return res.status(500).json({ error: "Public site content is unavailable" });
    // Shared cache only for the anonymous, published content response.
    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=30, stale-while-revalidate=60");
    res.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
    return res.json({ content: data?.content?.published || null });
  });

  app.get("/api/admin/platform-site-cms", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const { data, error } = await supabaseAdmin.from("settings").select("content,updated_at").eq("id", "platform_site_cms").maybeSingle();
    if (error) return res.status(500).json({ error: "Site CMS could not be loaded" });
    const envelope = data?.content || {};
    return res.json({ content: { draft: envelope.draft || null, published: envelope.published || null, revisions: envelope.revisions || [], updatedAt: data?.updated_at || null, publishedAt: envelope.publishedAt || null } });
  });

  app.put("/api/admin/platform-site-cms", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({ content: z.record(z.string(), z.unknown()) }), req, res);
    if (!body) return;
    const validationError = validatePlatformSiteCms(body.content);
    if (validationError) return res.status(validationError.includes("500 KB") ? 413 : 400).json({ error: validationError });
    const { data: existing, error: readError } = await supabaseAdmin.from("settings").select("content").eq("id", "platform_site_cms").maybeSingle();
    if (readError) return res.status(500).json({ error: "Current CMS content could not be read" });
    const now = new Date().toISOString();
    const nextEnvelope = { ...(existing?.content || {}), draft: body.content };
    const { error } = await supabaseAdmin.from("settings").upsert({ id: "platform_site_cms", content: nextEnvelope, updated_at: now }, { onConflict: "id" });
    if (error) {
      console.error("Platform site CMS save failed", error.message);
      return res.status(500).json({ error: "Site content could not be saved" });
    }
    return res.json({ success: true, content: { ...nextEnvelope, updatedAt: now } });
  });

  app.post("/api/admin/platform-site-cms/publish", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({ content: z.record(z.string(), z.unknown()) }), req, res);
    if (!body) return;
    const validationError = validatePlatformSiteCms(body.content);
    if (validationError) return res.status(validationError.includes("500 KB") ? 413 : 400).json({ error: validationError });
    const pageEntries = body.content.pages && typeof body.content.pages === "object" ? Object.entries(body.content.pages as Record<string, any>) : [];
    if (pageEntries.some(([, page]) => page?.replacePageContent === true && (!Array.isArray(page.sections) || page.sections.length === 0))) return res.status(400).json({ error: "Add at least one section to every CMS-built page before publishing" });
    const { data: existing, error: readError } = await supabaseAdmin.from("settings").select("content").eq("id", "platform_site_cms").maybeSingle();
    if (readError) return res.status(500).json({ error: "Current CMS content could not be read" });
    const now = new Date().toISOString();
    const oldPublished = existing?.content?.published;
    const revisions = Array.isArray(existing?.content?.revisions) ? existing.content.revisions : [];
    const nextEnvelope = { ...(existing?.content || {}), draft: body.content, published: body.content, publishedAt: now, revisions: oldPublished ? [{ publishedAt: existing.content.publishedAt || now, content: oldPublished }, ...revisions].slice(0, 10) : revisions };
    const { error } = await supabaseAdmin.from("settings").upsert({ id: "platform_site_cms", content: nextEnvelope, updated_at: now }, { onConflict: "id" });
    if (error) {
      console.error("Platform site CMS publish failed", error.message);
      return res.status(500).json({ error: "Site content could not be published" });
    }
    return res.json({ success: true, content: { ...nextEnvelope, updatedAt: now } });
  });
}
