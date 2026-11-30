type Dependencies = {
  app: any;
  authenticate: any;
  supabaseAdmin: any;
};

const REQUIRED_SCHEMA_VERSION = "202606250001_operational_readiness";

export function registerSystemStatusRoutes(deps: Dependencies) {
  const { app, authenticate, supabaseAdmin } = deps;

  app.get("/api/system/status", authenticate, async (_req: any, res: any) => {
    try {
      const [{ error: databaseError }, { data: schemaVersion, error: schemaError }] = await Promise.all([
        supabaseAdmin.from("settings").select("id").limit(1),
        supabaseAdmin.from("platform_schema_versions").select("version,applied_at").eq("version", REQUIRED_SCHEMA_VERSION).maybeSingle(),
      ]);
      const databaseOk = !databaseError;
      const schemaOk = Boolean(schemaVersion) && !schemaError;
      return res.json({
        status: databaseOk && schemaOk ? "ok" : "degraded",
        timestamp: new Date().toISOString(),
        database: databaseOk ? { ok: true } : { ok: false, message: "Database connectivity check failed." },
        schema: schemaOk
          ? { ok: true, requiredVersion: REQUIRED_SCHEMA_VERSION, appliedAt: schemaVersion.applied_at }
          : { ok: false, requiredVersion: REQUIRED_SCHEMA_VERSION, message: "Required schema migration has not been recorded yet." },
      });
    } catch {
      return res.status(500).json({ status: "error", error: "System status is unavailable." });
    }
  });
}
