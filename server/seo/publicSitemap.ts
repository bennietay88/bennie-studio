const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function buildCustomerSitemapXml(host: string, pages: Array<{ slug?: string | null }>, lastModified?: string | null) {
  const safeHost = host.toLowerCase().replace(/[^a-z0-9.-]/g, "");
  if (!safeHost || safeHost !== host.toLowerCase()) throw new Error("Invalid sitemap host");
  const urls = new Set<string>(["https://" + safeHost + "/"]);
  for (const page of pages) {
    const slug = String(page?.slug || "").trim().replace(/^\/+|\/+$/g, "");
    if (!slug || slug === "home") continue;
    if (!/^[a-z0-9]+(?:[-/][a-z0-9]+)*$/i.test(slug)) continue;
    urls.add("https://" + safeHost + "/" + slug);
  }
  const lastmod = lastModified && !Number.isNaN(Date.parse(lastModified)) ? new Date(lastModified).toISOString() : null;
  const entries = [...urls].map((url) => "  <url><loc>" + escapeXml(url) + "</loc>" + (lastmod ? "<lastmod>" + lastmod + "</lastmod>" : "") + "</url>").join("\n");
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" + entries + "\n</urlset>";
}

export function buildCustomerRobotsTxt(host: string) {
  const safeHost = host.toLowerCase().replace(/[^a-z0-9.-]/g, "");
  if (!safeHost || safeHost !== host.toLowerCase()) throw new Error("Invalid robots host");
  return "User-agent: *\nAllow: /\nSitemap: https://" + safeHost + "/sitemap.xml\n";
}
