// Only normalize the historical first-party cross-site CTA signatures.
const publicRoutes = new Set(["/", "/website-audit", "/pricing", "/generate-preview", "/book-demo"]);
const allowedKeys = new Set(["source", "industry", "service", "template", "landing_page", "utm_source", "utm_medium", "utm_campaign", "utm_content"]);
const brandCampaigns = new Set(["website-review", "managed-website", "custom-website", "consultation", "dental", "website-growth"]);

export function normalizeLegacyMarketingUrl(input: URL): URL | null {
  if (input.hostname !== "app.bennietay.com" || !publicRoutes.has(input.pathname)) return null;
  const entries = Array.from(input.searchParams.entries());
  if (entries.length <= 3 || new Set(entries.map(([key]) => key)).size !== entries.length || entries.some(([key]) => !allowedKeys.has(key))) return null;
  const params = input.searchParams;
  const source = params.get("source") || "";
  const campaign = params.get("utm_campaign") || "";
  const medium = params.get("utm_medium");
  const utmSource = params.get("utm_source");
  const content = params.get("utm_content");
  const brand = source === "bennietay" && utmSource === "bennietay.com" && medium === "website" && brandCampaigns.has(campaign) && content === null;
  const brandHome = input.pathname === "/" && source === "bennietay.com" && utmSource === "bennietay.com" && medium === "referral" && campaign === "solution" && content === "managed";
  const portfolio = input.pathname === "/generate-preview" && source.startsWith("portfolio_") && utmSource === "portfolio.bennietay.com" && medium === "referral" && campaign === "website_preview" && content === source;
  if (!brand && !brandHome && !portfolio) return null;

  const target = new URL(input.toString());
  target.search = "";
  for (const key of ["source", "industry", "service", "template", "landing_page"]) {
    const value = params.get(key);
    if (value !== null) target.searchParams.set(key, value);
  }
  // Functional inputs and CTA placement take priority over redundant tracking.
  if (Array.from(target.searchParams).length > 3) return null;
  if (!portfolio) {
    for (const key of ["utm_campaign", "utm_source", "utm_content"]) {
      if (Array.from(target.searchParams).length >= 3) break;
      const value = params.get(key);
      if (value !== null) target.searchParams.set(key, value);
    }
  }
  return target;
}
