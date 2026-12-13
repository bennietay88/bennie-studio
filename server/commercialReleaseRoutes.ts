import { loadCommercialReadiness } from "./commercialReadiness.js";
import { PILOT_SETTINGS_ID, readPilotControls, signPilotRelease } from "./commercialPilotControls.js";

type Dependencies = {
  app: any;
  supabaseAdmin: any;
  getStripe: () => Promise<any>;
  authenticate: any;
  superAdminOnly: any;
  rateLimit: any;
  z: any;
  validateBody: any;
  previewClaimSecret: () => string;
};

export async function getPilotRelease(db: any, id: string, secret: string) {
  try {
    return (await readPilotControls(db, secret)).releases[id] || null;
  } catch {
    return null;
  }
}

export function registerCommercialReleaseRoutes(deps: Dependencies) {
  const { app, supabaseAdmin, getStripe, authenticate, superAdminOnly, rateLimit, z, validateBody, previewClaimSecret } = deps;

  app.get(
    "/api/admin/commercial-readiness",
    authenticate,
    superAdminOnly,
    rateLimit({ windowMs: 60_000, max: 5, keyPrefix: "commercial-readiness" }),
    async (_req: any, res: any) => {
      try {
        res.setHeader("Cache-Control", "no-store");
        return res.json(await loadCommercialReadiness(supabaseAdmin, getStripe));
      } catch {
        return res.status(503).json({ error: "Commercial readiness data unavailable" });
      }
    },
  );

  app.get("/api/admin/commercial-pilot-controls", authenticate, superAdminOnly, async (_req: any, res: any) => {
    try {
      const { releases, updatedAt } = await readPilotControls(supabaseAdmin, previewClaimSecret());
      res.setHeader("Cache-Control", "no-store");
      return res.json({ releases, updatedAt });
    } catch {
      return res.status(503).json({ error: "Pilot release settings unavailable." });
    }
  });

  app.patch(
    "/api/admin/commercial-pilot-controls",
    authenticate,
    superAdminOnly,
    rateLimit({ windowMs: 60_000, max: 12, keyPrefix: "pilot-release" }),
    async (req: any, res: any) => {
      const body = validateBody(
        z.object({
          id: z.enum(["conversion-sprint", "website-care", "agency-partner", "custom-wordpress"]),
          enabled: z.boolean(),
          terms: z.string().trim().min(20).max(3000),
          confirmation: z.literal("APPROVE COMMERCIAL PILOT"),
        }).strict(),
        req,
        res,
      );
      if (!body) return;

      try {
        const secret = previewClaimSecret();
        const current = await readPilotControls(supabaseAdmin, secret);
        const release = {
          enabled: body.enabled,
          terms: body.terms,
          approvedAt: new Date().toISOString(),
          approvedBy: req.user.id,
        };
        const content = {
          ...current.raw,
          [body.id]: { ...release, signature: signPilotRelease(body.id, release, secret) },
        };
        const result = current.updatedAt
          ? await supabaseAdmin.from("settings").update({ content, updated_at: release.approvedAt })
              .eq("id", PILOT_SETTINGS_ID).eq("updated_at", current.updatedAt).select("id").maybeSingle()
          : await supabaseAdmin.from("settings").insert({ id: PILOT_SETTINGS_ID, content, updated_at: release.approvedAt })
              .select("id").maybeSingle();
        if (result.error || !result.data) return res.status(409).json({ error: "Settings changed; refresh and retry." });
        return res.json({ success: true, release });
      } catch {
        return res.status(503).json({ error: "Pilot release setting could not be saved." });
      }
    },
  );
}
