import type { TechnicalAuditFinding } from "./auditEngine.js";

export type OrganicPageSnapshot = {
  url: string;
  statusCode: number;
  responseTimeMs: number;
  html: string;
  internalLinks?: string[];
  brokenInternalLinks?: string[];
};

export type OrganicSiteAudit = {
  pageCount: number;
  successfulPages: number;
  score: number;
  findings: TechnicalAuditFinding[];
  metrics: {
    pagesWithMissingAlt: number;
    imagesWithoutAlt: number;
    pagesWithoutViewport: number;
    pagesWithoutOpenGraph: number;
    pagesWithMultipleH1: number;
    pagesWithDuplicateTitle: number;
    pagesWithDuplicateDescription: number;
    pagesWithNoindex: number;
    pagesWithInvalidJsonLd: number;
    brokenInternalLinks: number;
    internalLinksChecked: number;
    pagesWithLongTitle: number;
    pagesWithLongDescription: number;
  };
};

const text = (value: string) => value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
const attr = (tag: string, name: string) => {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return String(match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
};
const meta = (html: string, name: string) => {
  const tags = html.match(/<meta\\b[^>]*>/gi) || [];
  for (const tag of tags) {
    if ([attr(tag, "name"), attr(tag, "property")].some((v) => v.toLowerCase() === name.toLowerCase())) return attr(tag, "content");
  }
  return "";
};
const titleOf = (html: string) => text(html.match(/<title\\b[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1] || "");
const normalize = (value: string) => value.trim().replace(/\\s+/g, " ").toLocaleLowerCase();
const safeHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch { return null; }
};

/** Reject non-web protocols, credentials, localhost and literal private/reserved IPs before a crawler fetch. */
export function validateCrawlTarget(value: string, rootHost?: string): { ok: boolean; url?: string; reason?: string } {
  const url = safeHttpUrl(value);
  if (!url) return { ok: false, reason: "Only valid HTTP(S) URLs are crawlable." };
  if (url.username || url.password) return { ok: false, reason: "URLs containing credentials are not allowed." };
  const host = url.hostname.toLowerCase().replace(/^\\[|\\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "metadata.google.internal") {
    return { ok: false, reason: "Local and metadata hosts are not crawlable." };
  }
  if (/^(127\\.|10\\.|192\\.168\\.|169\\.254\\.|0\\.)/.test(host) || /^172\\.(1[6-9]|2[0-9]|3[01])\\./.test(host) || host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) {
    return { ok: false, reason: "Private and link-local addresses are not crawlable." };
  }
  if (rootHost && host !== rootHost.toLowerCase()) return { ok: false, reason: "Cross-domain crawling is not allowed." };
  url.hash = "";
  return { ok: true, url: url.toString() };
}

export function extractSitemapUrls(xml: string, baseUrl: string, limit = 500): string[] {
  const base = safeHttpUrl(baseUrl);
  if (!base) return [];
  const matches = [...xml.matchAll(/<loc>\\s*([^<]+?)\\s*<\\/loc>/gi)].map((match) => {
    try { return new URL(text(match[1]), base).toString(); } catch { return ""; }
  });
  return [...new Set(matches.filter((item) => {
    const checked = validateCrawlTarget(item, base.hostname);
    return checked.ok;
  }))].slice(0, Math.max(1, Math.min(limit, 2000)));
}

export function analyzeOrganicSite(pages: OrganicPageSnapshot[]): OrganicSiteAudit {
  const titleCounts = new Map<string, number>();
  const descriptionCounts = new Map<string, number>();
  const parsed = pages.map((page) => {
    const title = titleOf(page.html);
    const description = meta(page.html, "description");
    if (title) titleCounts.set(normalize(title), (titleCounts.get(normalize(title)) || 0) + 1);
    if (description) descriptionCounts.set(normalize(description), (descriptionCounts.get(normalize(description)) || 0) + 1);
    const images = page.html.match(/<img\\b[^>]*>/gi) || [];
    const missingAlt = images.filter((image) => !attr(image, "alt")).length;
    const jsonLd = [...page.html.matchAll(/<script\\b[^>]*type=["']application\\/ld\\+json["'][^>]*>([\\s\\S]*?)<\\/script>/gi)];
    const invalidJsonLd = jsonLd.filter((match) => {
      try { JSON.parse(match[1].trim()); return false; } catch { return true; }
    }).length;
    const h1 = (page.html.match(/<h1\\b/gi) || []).length;
    return {
      page, title, description, missingAlt, h1, invalidJsonLd,
      noindex: /(?:^|[,;\\s])(?:noindex|none)(?:$|[,;\\s])/i.test(meta(page.html, "robots") + " " + meta(page.html, "googlebot")),
      viewport: Boolean(meta(page.html, "viewport")),
      openGraph: Boolean(meta(page.html, "og:title") || meta(page.html, "og:description") || meta(page.html, "og:image")),
    };
  });
  const metrics = {
    pagesWithMissingAlt: parsed.filter((item) => item.missingAlt > 0).length,
    imagesWithoutAlt: parsed.reduce((sum, item) => sum + item.missingAlt, 0),
    pagesWithoutViewport: parsed.filter((item) => !item.viewport).length,
    pagesWithoutOpenGraph: parsed.filter((item) => !item.openGraph).length,
    pagesWithMultipleH1: parsed.filter((item) => item.h1 > 1).length,
    pagesWithDuplicateTitle: parsed.filter((item) => Boolean(item.title) && (titleCounts.get(normalize(item.title)) || 0) > 1).length,
    pagesWithDuplicateDescription: parsed.filter((item) => Boolean(item.description) && (descriptionCounts.get(normalize(item.description)) || 0) > 1).length,
    pagesWithNoindex: parsed.filter((item) => item.noindex).length,
    pagesWithInvalidJsonLd: parsed.filter((item) => item.invalidJsonLd > 0).length,
    brokenInternalLinks: pages.reduce((sum, item) => sum + (item.brokenInternalLinks?.length || 0), 0),
    internalLinksChecked: pages.reduce((sum, item) => sum + (item.internalLinks?.length || 0), 0),
    pagesWithLongTitle: parsed.filter((item) => item.title.length > 60).length,
    pagesWithLongDescription: parsed.filter((item) => item.description.length > 160).length,
  };
  const findings: TechnicalAuditFinding[] = [];
  const add = (key: string, severity: TechnicalAuditFinding["severity"], title: string, count: number, action: string) => {
    if (!count) return;
    findings.push({
      issueKey: key, moduleKey: "technical", severity, title,
      whatWeFound: `${count} of ${pages.length} crawled pages are affected.`,
      whyItMatters: "This can reduce clarity, accessibility, crawl quality, or the usefulness of search result presentation.",
      recommendedAction: action,
      evidence: { affectedPageCount: count, totalPages: pages.length },
      affectedUrls: parsed.filter((item) => {
        if (key === "missing_image_alt") return item.missingAlt > 0;
        if (key === "missing_viewport") return !item.viewport;
        if (key === "missing_open_graph") return !item.openGraph;
        if (key === "multiple_h1") return item.h1 > 1;
        if (key === "duplicate_title") return Boolean(item.title) && (titleCounts.get(normalize(item.title)) || 0) > 1;
        if (key === "duplicate_description") return Boolean(item.description) && (descriptionCounts.get(normalize(item.description)) || 0) > 1;
        if (key === "noindex_page") return item.noindex;
        if (key === "invalid_jsonld") return item.invalidJsonLd > 0;
        if (key === "long_title") return item.title.length > 60;
        if (key === "long_description") return item.description.length > 160;
        if (key === "broken_internal_links") return Boolean(item.page.brokenInternalLinks?.length);
        return false;
      }).map((item) => item.page.url),
      effort: "low",
    });
  };
  add("missing_image_alt", "medium", "Images are missing alternative text", metrics.pagesWithMissingAlt, "Add concise, useful alt text to informative images; use empty alt text only for decorative images.");
  add("missing_viewport", "high", "Mobile viewport metadata is missing", metrics.pagesWithoutViewport, "Add a responsive viewport meta tag and verify the page at mobile widths.");
  add("missing_open_graph", "low", "Social sharing metadata is incomplete", metrics.pagesWithoutOpenGraph, "Add accurate Open Graph title, description and representative image metadata.");
  add("multiple_h1", "medium", "Pages contain multiple H1 headings", metrics.pagesWithMultipleH1, "Use a clear primary heading and organize supporting sections with H2 and H3 headings.");
  add("duplicate_title", "high", "Page titles are duplicated", metrics.pagesWithDuplicateTitle, "Write distinct titles that describe each page's actual content and search intent.");
  add("duplicate_description", "medium", "Meta descriptions are duplicated", metrics.pagesWithDuplicateDescription, "Write unique descriptions that accurately summarize each page.");
  add("noindex_page", "critical", "Public pages contain noindex directives", metrics.pagesWithNoindex, "Confirm whether exclusion is intentional; remove noindex only from pages approved for indexing.");
  add("invalid_jsonld", "medium", "Structured data contains invalid JSON", metrics.pagesWithInvalidJsonLd, "Correct JSON syntax and validate that structured data matches visible page content.");
  add("broken_internal_links", "high", "Internal links are broken", metrics.brokenInternalLinks, "Repair, redirect or remove each confirmed broken internal link, then recrawl.");
  add("long_title", "low", "Some page titles are unusually long", metrics.pagesWithLongTitle, "Review titles for clarity and remove repetition; length is a guideline, not a strict ranking rule.");
  add("long_description", "low", "Some meta descriptions are unusually long", metrics.pagesWithLongDescription, "Make descriptions concise and page-specific; search engines may generate their own snippets.");
  const totalChecks = pages.length * 7;
  const failures = metrics.pagesWithMissingAlt + metrics.pagesWithoutViewport + metrics.pagesWithMultipleH1 + metrics.pagesWithDuplicateTitle + metrics.pagesWithDuplicateDescription + metrics.pagesWithNoindex + metrics.pagesWithInvalidJsonLd;
  return {
    pageCount: pages.length,
    successfulPages: pages.filter((page) => page.statusCode >= 200 && page.statusCode < 400).length,
    score: totalChecks ? Math.max(0, Math.round(100 * (1 - failures / totalChecks))) : 0,
    findings,
    metrics,
  };
}

export type GeoReadinessInput = {
  html: string;
  businessName?: string;
  description?: string;
  services?: string[];
  address?: string;
  phone?: string;
  sameAs?: string[];
  authorName?: string;
};

export function analyzeGeoReadiness(input: GeoReadinessInput) {
  const jsonLd = [...input.html.matchAll(/<script\\b[^>]*type=["']application\\/ld\\+json["'][^>]*>([\\s\\S]*?)<\\/script>/gi)];
  const parsed: any[] = [];
  for (const match of jsonLd) {
    try {
      const value = JSON.parse(match[1].trim());
      parsed.push(...(Array.isArray(value) ? value : [value]));
    } catch { /* Invalid JSON-LD is reported by the technical audit. */ }
  }
  const graph = parsed.flatMap((item) => Array.isArray(item["@graph"]) ? item["@graph"] : [item]);
  const types = graph.flatMap((item) => Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]]).filter(Boolean);
  const visibleText = text(input.html).toLowerCase();
  const checks = {
    businessIdentity: Boolean(input.businessName && visibleText.includes(input.businessName.toLowerCase())),
    businessDescription: Boolean(input.description && input.description.length >= 80),
    serviceClarity: Boolean(input.services?.length && input.services.some((service) => visibleText.includes(service.toLowerCase()))),
    entitySchema: types.some((type) => ["Organization", "LocalBusiness", "ProfessionalService", "Person"].includes(type)),
    serviceSchema: types.includes("Service") || graph.some((item) => item.offers || item.makesOffer),
    contactConsistency: Boolean(input.phone && visibleText.includes(input.phone)),
    authorTransparency: Boolean(input.authorName && visibleText.includes(input.authorName.toLowerCase())),
    externalEntityReferences: Boolean(input.sameAs?.length && graph.some((item) => Array.isArray(item.sameAs) && item.sameAs.length)),
    crawlableContent: visibleText.length >= 300,
  };
  const passed = Object.values(checks).filter(Boolean).length;
  const recommendations = Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => ({
    businessIdentity: "Make the business name and core identity clear in visible page content.",
    businessDescription: "Add a specific, factual business description that explains who you serve and what you do.",
    serviceClarity: "Describe each important service in visible, crawlable page content.",
    entitySchema: "Add accurate Organization, Person or appropriate LocalBusiness JSON-LD.",
    serviceSchema: "Add Service or Offer structured data only where it accurately reflects visible content.",
    contactConsistency: "Keep displayed contact details consistent with the business profile and structured data.",
    authorTransparency: "Identify responsible authors or reviewers for expert content where appropriate.",
    externalEntityReferences: "Add verified official profile links using sameAs; never invent profiles.",
    crawlableContent: "Ensure essential information is available in crawlable HTML, not only images or client-only widgets.",
  } as Record<string, string>)[key]);
  return { score: Math.round((passed / Object.keys(checks).length) * 100), checks, recommendations, schemaTypes: [...new Set(types)] };
}
