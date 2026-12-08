import { publicPortfolioItemSchema } from "./adminValidation.js";
import { isActivePublicHttpsUrl } from "./publicLinks.js";

const MAX = { id: 120, title: 160, field: 1000, short: 240, tag: 80 };
const classifications = new Set([
  "Client Project", "Internal Product", "Internal Demo", "Concept Project",
  "Template", "Redesign Exercise"
]);

export interface PublicPortfolioItem {
  id: string; title: string; industry: string; category: string;
  classification: string; year: string; image: string; description: string;
  challenge: string; solution: string; tags: string[]; caseStudyUrl: string;
  projectUrl: string; pages: string[]; style: string; location: string;
  primary: string; accent: string; displayOrder: number; mobileImage: string;
  galleryImages: string[]; serviceType: "managed" | "wordpress"; ctaLabel: string;
  featured: boolean; results: { label: string; value: string }[]; ctaUrl: string;
}

function text(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/\p{Cc}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function https(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    return isActivePublicHttpsUrl(url.href) ? url.toString() : "";
  } catch { return ""; }
}

function caseStudy(value: unknown, slug: string): string {
  const raw = text(value, MAX.field);
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\")) {
    return raw.replace(/-example(?=\/|$)/gi, "");
  }
  return https(raw) || `/portfolio/${slug}`;
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
}

export function serializePublicPortfolioItem(raw: unknown): PublicPortfolioItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const title = text(item.title, MAX.title);
  const id = text(item.id || item.slug || title, MAX.id);
  const slug = slugify(text(item.slug || id, MAX.id)).replace(/-example$/i, "");
  const image = https(item.image);
  const description = text(item.description, MAX.field);
  if (!id || !title || title.length < 2 || !image || !description) return null;

  const rawClassification = text(item.classification, 80);
  const classification = rawClassification === "Starting Direction" || rawClassification === "starting-direction"
    ? "Concept Project"
    : classifications.has(rawClassification)
    ? rawClassification
    : "Concept Project";
  const tags = Array.isArray(item.tags)
    ? item.tags.map((tag) => text(tag, MAX.tag)).filter(Boolean).slice(0, 20)
    : [];
  const pages = Array.isArray(item.pages)
    ? item.pages.map((page) => text(page, 100)).filter(Boolean).slice(0, 30)
    : [];
  const output = {
    id, title,
    industry: text(item.industry, 120),
    category: text(item.category, 120),
    classification,
    year: text(item.year, 10),
    image,
    displayOrder: typeof item.displayOrder === "number" && Number.isFinite(item.displayOrder) ? Math.max(0, Math.min(999, Math.round(item.displayOrder))) : 100,
    mobileImage: https(item.mobileImage),
    galleryImages: Array.isArray(item.galleryImages) ? item.galleryImages.map(https).filter(Boolean).slice(0, 8) : [],
    serviceType: item.serviceType === "wordpress" ? "wordpress" : "managed",
    ctaLabel: text(item.ctaLabel, 100),
    ctaUrl: https(item.ctaUrl),
    featured: item.featured === true,
    results: ["Client Project", "Internal Product"].includes(classification) && Array.isArray(item.results)
      ? item.results.slice(0, 10).filter((result): result is Record<string, unknown> => !!result && typeof result === "object")
        .map((result) => ({ label: text(result.label, 100), value: text(result.value, 100) }))
        .filter((result) => result.label && result.value)
      : [],
    description,
    challenge: text(item.challenge, MAX.field),
    solution: text(item.solution, MAX.field),
    tags,
    caseStudyUrl: caseStudy(item.caseStudyUrl, slug),
    projectUrl: classification === "Client Project" ? https(item.projectUrl) : "",
    pages,
    style: text(item.style, 120),
    location: text(item.location, 120),
    primary: /^#[0-9a-f]{6}$/i.test(text(item.primary, 7)) ? text(item.primary, 7) : "",
    accent: /^#[0-9a-f]{6}$/i.test(text(item.accent, 7)) ? text(item.accent, 7) : ""
  };
  const parsed = publicPortfolioItemSchema.safeParse(output);
  return parsed.success ? parsed.data : null;
}
