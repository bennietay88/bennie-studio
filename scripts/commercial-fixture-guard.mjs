// Fail before sign-in, invitation or mutation if the fixture is not isolated.
const PRODUCTION_REF = "fxwjwnnqaczdhschqgef";
export function validateCommercialFixture(env) {
  const parse = (value, label) => {
    let url;
    try { url = new URL(value); } catch { throw Error("Invalid "+label); }
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        url.pathname !== "/" || url.search || url.hash) throw Error("Expected clean HTTPS origin for "+label);
    return url;
  };
  const app = parse(env.COMMERCIAL_E2E_BASE_URL, "fixture app");
  const db = parse(env.COMMERCIAL_E2E_SUPABASE_URL, "fixture database");
  const ref = env.COMMERCIAL_E2E_ISOLATED_PROJECT_REF;
  if (!/^[a-z0-9]{20}$/.test(ref || "") || ref === PRODUCTION_REF || db.hostname !== ref+".supabase.co")
    throw Error("Commercial E2E requires an exact, separate Supabase project reference");
  const host = app.hostname.toLowerCase();
  if (env.VERCEL_ENV === "production" || host === "bennietay.com" || host.endsWith(".bennietay.com") ||
      host === "bennietay-studio-theta.vercel.app" || host === "bennietay-studio-bennie7.vercel.app" ||
      host.includes("-git-main-") || host === "bennietay-studio.vercel.app")
    throw Error("Commercial E2E refuses known production targets, even with legacy override");
  if (env.COMMERCIAL_E2E_CONFIRMED_ISOLATED !== "true")
    throw Error("Verify the target deployment uses the isolated project before enabling fixture execution");
  return {appOrigin:app.origin,dbOrigin:db.origin};
}
