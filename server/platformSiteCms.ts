const ALLOWED_PATHS = new Set(["/", "/services", "/about", "/resources", "/contact", "/templates", "/pricing", "/how-it-works", "/case-studies", "/website-audit", "/generate-preview", "/dental-clinics", "/clinic-website-design", "/renovation-contractor-website-design", "/beauty-salon-website-design", "/tuition-centre-website-design", "/consultant-website-design", "/professional-services-website-design", "/accounting-firm-website-design", "/local-service-website-design", "/pay-monthly-websites", "/website-subscription-service"]);
const REPLACEABLE_PATHS = new Set(["/services", "/about", "/resources", "/templates", "/how-it-works", "/case-studies", "/dental-clinics", "/clinic-website-design", "/renovation-contractor-website-design", "/beauty-salon-website-design", "/tuition-centre-website-design", "/consultant-website-design", "/professional-services-website-design", "/accounting-firm-website-design", "/local-service-website-design"]);

export function validatePlatformSiteCms(content: Record<string, unknown>) {
  const pages = content.pages && typeof content.pages === "object" ? Object.entries(content.pages as Record<string, unknown>) : [];
  if (pages.some(([pagePath]) => !ALLOWED_PATHS.has(pagePath))) return "The site CMS contains an unsupported page path";
  const header = content.header && typeof content.header === "object" ? content.header as any : {};
  const navigation = header.navigation;
  if (!Array.isArray(navigation) || navigation.length > 12 || navigation.some((item) => typeof item?.label !== "string" || typeof item?.href !== "string" || (!item.href.startsWith("/") && !/^https?:\/\//i.test(item.href)) || item.href.startsWith("//"))) return "Navigation links must have a label and a safe site or HTTPS destination";
  if (header.primaryCtaHref && typeof header.primaryCtaHref === "string" && ((!header.primaryCtaHref.startsWith("/") || header.primaryCtaHref.startsWith("//")) && !/^https?:\/\//i.test(header.primaryCtaHref))) return "The header button must link to a site page or a secure HTTPS address";
  for (const [pagePath, pageValue] of pages) {
    const page = pageValue && typeof pageValue === "object" ? pageValue as any : {};
    if (page.replacePageContent !== undefined && typeof page.replacePageContent !== "boolean") return "The page layout mode must be on or off";
    if (page.replacePageContent === true && !REPLACEABLE_PATHS.has(pagePath)) return "CMS-built page mode is not available for this page";
    if (page.noIndex !== undefined && typeof page.noIndex !== "boolean") return "Search indexing must be either enabled or disabled";
    if (page.canonicalUrl && (typeof page.canonicalUrl !== "string" || ((!page.canonicalUrl.startsWith("/") || page.canonicalUrl.startsWith("//")) && !/^https?:\/\//i.test(page.canonicalUrl)))) return "Canonical URLs must use a site path or HTTPS";
    if (page.ogImage && (typeof page.ogImage !== "string" || ((!page.ogImage.startsWith("/") || page.ogImage.startsWith("//")) && !/^https?:\/\//i.test(page.ogImage)))) return "Social images must use a site path or HTTPS";
    const pageHrefs = [page.primaryCtaHref, ...((Array.isArray(page.sections) ? page.sections : []).map((section: any) => section?.ctaHref))].filter(Boolean);
    if (pageHrefs.some((href) => typeof href !== "string" || !href.startsWith("/") || href.startsWith("//"))) return "Page buttons must link to a safe site page";
    if (Array.isArray(page.sections) && page.sections.length > 30) return "Each page can contain up to 30 CMS sections";
    if (Array.isArray(page.sections) && page.sections.some((section: any) => !["rich_text", "feature_grid", "faq", "image_text", "cta"].includes(section?.type) || (Array.isArray(section?.items) && section.items.length > 16))) return "The page contains an unsupported section type or too many section items";
  }
  const footerGroups = (content.footer as any)?.groups;
  if (Array.isArray(footerGroups) && footerGroups.some((group: any) => Array.isArray(group?.links) && group.links.some((link: any) => typeof link?.label !== "string" || typeof link?.href !== "string" || (!link.href.startsWith("/") && !/^https?:\/\//i.test(link.href)) || link.href.startsWith("//")))) return "Footer links must have a label and a safe site or HTTPS destination";
  if (Buffer.byteLength(JSON.stringify(content), "utf8") > 500_000) return "Site CMS content exceeds the 500 KB limit";
  return null;
}
