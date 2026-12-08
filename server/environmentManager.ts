import type { Application } from "express";
import { aiSecretKeys } from "./runtimeAiSecrets.js";
import { integrationKeys } from "./runtimeIntegrationSecrets.js";
const vaultKeys:readonly string[]=[...aiSecretKeys,...integrationKeys];

const runtimeKeys = ["SALES_REPLY_TO", "RESEND_FROM_EMAIL"] as const;
type RuntimeKey = typeof runtimeKeys[number];
type Store = { from: (table: string) => any; rpc: (name: string, params: any) => any };
const bootstrap = ["VITE_SUPABASE_URL","VITE_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","VERCEL_PROJECT_ID","VERCEL_TEAM_ID","CRON_SECRET"];
const build = ["VITE_ENABLE_TEST_ACCOUNT_BYPASS","VITE_UNIFIED_FUNNEL_TIERS_ENABLED","NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY","E2E_TEST","ENABLE_TEST_ACCOUNT_BYPASS","UNIFIED_FUNNEL_TIERS_ENABLED","STRIPE_TEST_DYNAMIC_PRICES"];
const integrations = ["RESEND_WEBHOOK_SECRET","STRIPE_WEBHOOK_SECRET","STRIPE_SECRET_KEY","STRIPE_PUBLISHABLE_KEY","HOSTINGER_MAIL_WEBHOOK_SECRET","RESEND_API_KEY","OPENAI_API_KEY","SALES_ARCHIVE_EMAIL"];
const flags = ["MULTI_SITE_DRAFT_LIFECYCLE","MULTI_SITE_DOMAINS","MULTI_SITE_PUBLICATION","MULTI_SITE_MEDIA_BACKUP","MULTI_SITE_ADDON_BILLING"];
const names = [...new Set([...bootstrap,...build,...integrations,...flags,...runtimeKeys,...vaultKeys])].sort();
const secretName = /(?:SECRET|API_KEY|SERVICE_ROLE_KEY|PASSWORD|TOKEN)/;
export function currentConfigProfile() {
  return process.env.VERCEL_ENV === "production" ? "production" : process.env.VERCEL_ENV === "preview" ? "preview" : "development";
}
export function isManagedRuntimeKey(key: string): key is RuntimeKey {
  return (runtimeKeys as readonly string[]).includes(key);
}
export function validEmailConfig(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
}
export function inventoryRows(env: NodeJS.ProcessEnv, managed: Record<string,string> = {}, vaultEnabled: readonly string[] = []) {
  return names.map(key => ({
    key,
    type: bootstrap.includes(key) ? "bootstrap" : build.includes(key) ? "build-time" : isManagedRuntimeKey(key) ? "runtime" : vaultKeys.includes(key) ? "vault" : "review",
    secret: secretName.test(key),
    configured: Boolean(env[key]?.trim()),
    managed: (isManagedRuntimeKey(key) && Boolean(managed[key])) || vaultEnabled.includes(key),
  }));
}
async function readOverrides(db: Store) {
  const { data,error } = await db.from("app_runtime_config").select("key,value").eq("application","bennie-studio").eq("environment",currentConfigProfile());
  if (error) throw new Error("Configuration store unavailable.");
  const values: Record<string,string> = {};
  for (const row of data ?? []) if (isManagedRuntimeKey(row.key) && validEmailConfig(row.value)) values[row.key] = row.value;
  return values;
}
export async function managedEmailConfig(db: Store, key: RuntimeKey): Promise<string | undefined> {
  if (process.env.E2E_TEST === "true" || !process.env.VERCEL_ENV) return undefined;
  try { return (await readOverrides(db))[key]; }
  catch { return undefined; } // Preserve the pre-existing deployment fallback.
}
export function registerEnvironmentManagerRoutes(app: Application, deps: {authenticate:any;superAdminOnly:any;supabaseAdmin:Store}) {
  const {authenticate,superAdminOnly,supabaseAdmin} = deps;
  app.get("/api/admin/environment-manager", authenticate, superAdminOnly, async (_req:any,res:any) => {
    res.set("Cache-Control","private, no-store");
    let managed: Record<string,string> = {};
    let storeReady = true;
    try { managed = await readOverrides(supabaseAdmin); } catch { storeReady = false; }
    let vaultEnabled: string[] = [];
    if (currentConfigProfile() === "production") {
      for (const table of ["app_ai_secret_registry","app_integration_secret_registry"]) { try { const {data,error} = await supabaseAdmin.from(table).select("key").eq("enabled",true); if(!error) vaultEnabled.push(...(data??[]).map((r:any)=>r.key).filter((k:string)=>vaultKeys.includes(k))); } catch { /* Separate Vault status panel reports availability. */ } }
    }
    return res.json({ application:"bennie-studio", environment:currentConfigProfile(), storeReady, rows:inventoryRows(process.env,managed,vaultEnabled), managed });
  });
  app.put("/api/admin/environment-manager/:key", authenticate, superAdminOnly, async (req:any,res:any) => {
    res.set("Cache-Control","private, no-store");
    const key = String(req.params.key);
    const value = req.body?.value;
    if (!isManagedRuntimeKey(key) || !(value === null || validEmailConfig(value))) return res.status(400).json({error:"Only approved email settings can be changed."});
    if (currentConfigProfile() !== "production") return res.status(403).json({error:"Writes are restricted to the production admin deployment."});
    try {
      const {error} = await supabaseAdmin.rpc("set_app_runtime_email_config",{p_key:key,p_value:value,p_actor:req.user.id});
      if(error) return res.status(503).json({error:"Configuration could not be saved."});
      return res.json({ok:true});
    } catch { return res.status(503).json({error:"Configuration could not be saved."}); }
  });
}
