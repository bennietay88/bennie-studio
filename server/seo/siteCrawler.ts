import { extractSitemapUrls, validateCrawlTarget, type OrganicPageSnapshot } from "./organicGrowthAudit.js";

export type CrawlFetchResult = { response: Response; finalUrl: string };
export type SiteCrawlResult = {
  pages: OrganicPageSnapshot[];
  rootUrl: string;
  sitemapUrlsDiscovered: number;
  skippedUrls: number;
  failedUrls: string[];
  robotsTxtFound: boolean;
  sitemapFound: boolean;
  timeBudgetExhausted: boolean;
};

const MAX_HTML_BYTES = 2_000_000;
const readLinks = (html: string, pageUrl: string, origin: string) => {
  const links = [...html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)]
    .map((match) => String(match[1] ?? match[2] ?? match[3] ?? "").trim())
    .filter(Boolean);
  return [...new Set(links.flatMap((href) => {
    try {
      const target = new URL(href, pageUrl);
      if (target.origin !== origin || !["http:", "https:"].includes(target.protocol)) return [];
      target.hash = "";
      return [target.toString()];
    } catch { return []; }
  }))];
};

/**
 * Bounded, same-origin HTML crawler. The supplied fetcher must enforce DNS/IP
 * SSRF protections on every request (including redirects); this module never
 * performs raw network access itself.
 */
export async function crawlOrganicSite(
  startUrl: string,
  fetchPage: (url: string) => Promise<CrawlFetchResult>,
  options: { maxPages?: number; maxBytesPerPage?: number; maxDurationMs?: number } = {},
): Promise<SiteCrawlResult> {
  const start = validateCrawlTarget(startUrl);
  if (!start.ok || !start.url) throw new Error(start.reason || "Invalid crawl target");
  const root = new URL(start.url);
  const maxPages = Math.max(1, Math.min(200, Math.floor(options.maxPages || 100)));
  const maxBytes = Math.max(64_000, Math.min(MAX_HTML_BYTES, options.maxBytesPerPage || MAX_HTML_BYTES));
  const maxDurationMs = Math.max(10_000, Math.min(120_000, options.maxDurationMs || 45_000));
  const deadline = Date.now() + maxDurationMs;
  const queue: string[] = [root.toString()];
  const queued = new Set(queue);
  const visited = new Set<string>();
  const pages: OrganicPageSnapshot[] = [];
  const failedUrls: string[] = [];
  let skippedUrls = 0;
  let robotsTxtFound = false;
  let sitemapFound = false;
  const robotsRules: Array<{ allow: boolean; path: string }> = [];
  let sitemapUrlsDiscovered = 0;

  // Fetch robots and sitemap through the same SSRF-safe transport.
  try {
    const robots = await fetchPage(new URL("/robots.txt", root).toString());
    robotsTxtFound = robots.response.ok;
    if (robots.response.ok) {
      const body = await robots.response.text();
      let appliesToAll = false;
      for (const rawLine of body.split(/\r?\n/)) {
        const line = rawLine.split("#", 1)[0].trim();
        const separator = line.indexOf(":");
        if (separator < 0) continue;
        const directive = line.slice(0, separator).trim().toLowerCase();
        const value = line.slice(separator + 1).trim();
        if (directive === "user-agent") appliesToAll = value === "*";
        else if (appliesToAll && (directive === "allow" || directive === "disallow") && value.startsWith("/")) {
          robotsRules.push({ allow: directive === "allow", path: value });
        }
      }
    }
  } catch { /* An unavailable robots file is recorded, not fatal. */ }
  try {
    const sitemap = await fetchPage(new URL("/sitemap.xml", root).toString());
    if (sitemap.response.ok) {
      const xml = await sitemap.response.text();
      if (new TextEncoder().encode(xml).byteLength <= maxBytes) {
        sitemapFound = true;
        const urls = extractSitemapUrls(xml, root.toString(), maxPages * 3);
        sitemapUrlsDiscovered = urls.length;
        for (const url of urls) {
          if (queued.has(url) || visited.has(url)) continue;
          if (queued.size >= maxPages * 3) break;
          queued.add(url);
          queue.push(url);
        }
      }
    }
  } catch { /* Sitemap discovery is optional; crawl linked pages regardless. */ }

  while (queue.length && pages.length < maxPages && Date.now() < deadline) {
    const requestedUrl = queue.shift()!;
    if (visited.has(requestedUrl)) continue;
    visited.add(requestedUrl);
    const checked = validateCrawlTarget(requestedUrl, root.hostname);
    if (!checked.ok || !checked.url) { skippedUrls += 1; continue; }
    const parsedTarget = new URL(checked.url);
    const path = parsedTarget.pathname + parsedTarget.search;
    const matchingRule = robotsRules
      .filter((rule) => rule.path && path.startsWith(rule.path))
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (matchingRule && !matchingRule.allow) { skippedUrls += 1; continue; }
    try {
      const pageStartedAt = Date.now();
      const { response, finalUrl } = await fetchPage(checked.url);
      const final = validateCrawlTarget(finalUrl, root.hostname);
      if (!final.ok || !final.url || new URL(final.url).origin !== root.origin) {
        skippedUrls += 1;
        continue;
      }
      if (!response.ok) {
        failedUrls.push(requestedUrl);
        continue;
      }
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) continue;
      const html = await response.text();
      if (!html.trim() || new TextEncoder().encode(html).byteLength > maxBytes) {
        failedUrls.push(requestedUrl);
        continue;
      }
      const internalLinks = readLinks(html, final.url, root.origin);
      if (pages.some((page) => page.url === final.url)) continue;
      pages.push({
        url: final.url,
        statusCode: response.status,
        responseTimeMs: Date.now() - pageStartedAt,
        html,
        internalLinks,
      });
      for (const link of internalLinks) {
        if (queued.has(link) || visited.has(link) || queue.length + pages.length >= maxPages * 3) continue;
        queued.add(link);
        queue.push(link);
      }
    } catch {
      failedUrls.push(requestedUrl);
    }
  }

  // A URL in sitemap and page links may have failed; cap the diagnostic list.
  const timeBudgetExhausted = queue.length > 0 && Date.now() >= deadline;
  if (timeBudgetExhausted) skippedUrls += queue.length;
  return { pages, rootUrl: root.toString(), sitemapUrlsDiscovered, skippedUrls, failedUrls: failedUrls.slice(0, 200), robotsTxtFound, sitemapFound, timeBudgetExhausted };
}
