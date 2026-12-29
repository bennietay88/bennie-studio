import {
  customServiceGroups,
  formatCustomServicePrice,
  getCustomServiceInterest,
  type CustomService,
} from "./customServiceCatalogue";
import { WORK_SAMPLES } from "./unifiedPortfolioStudies";

export const DISCOVERY_MARKETS = ["UK", "SG", "MY", "AU", "US", "CA"] as const;
export type DiscoveryMarket = (typeof DISCOVERY_MARKETS)[number];
export const OPPORTUNITY_STATUSES = ["discovered", "proposal_ready", "applied", "follow_up", "won", "lost", "archived", "expired"] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];
export type CompetitionLevel = "low" | "medium" | "high" | "unknown";
export type ApplicationFeeStatus = "free" | "paid" | "unknown";
export type EligibilityStatus = "eligible" | "review_required" | "not_eligible";

export const DISCOVERY_SCORE_WEIGHTS = {
  explicitBuyingIntent: 25,
  capabilityMatch: 20,
  budgetProfitability: 15,
  freshness: 15,
  competition: 10,
  portfolioRelevance: 10,
  freeApplication: 5,
} as const;

export const DISCOVERY_SERVICES: CustomService[] = customServiceGroups.flatMap((group) => [...group.services]) as CustomService[];
export const DISCOVERY_SERVICE_OPTIONS = DISCOVERY_SERVICES.map((service) => ({
  id: service.id,
  name: service.name,
  group: customServiceGroups.find((group) => group.services.some((item) => item.id === service.id))?.title || "Other",
  usdGuide: formatCustomServicePrice(service, "INTL"),
  effortHours: estimatedEffort(service.id),
}));

function estimatedEffort(id: string): { min: number; max: number } {
  const values: Record<string, [number, number]> = {
    "landing-page": [4, 8], "homepage-redesign": [4, 8], "content-updates": [1, 4],
    "contact-form-setup": [2, 4], "mobile-improvements": [3, 8], "analytics-setup": [2, 5],
    "enquiry-dashboard": [8, 16], "wordpress-migration": [6, 16], "business-website": [30, 55],
    "premium-wordpress": [45, 80], "cms-crm-website": [70, 130], "custom-business-app": [100, 220],
    "online-store": [60, 120], "website-maintenance": [2, 4], "website-management": [4, 8],
    "crm-analytics-support": [4, 10],
  };
  const pair = values[id] || [4, 12];
  return { min: pair[0], max: pair[1] };
}

export type ScorePart = { earned: number; max: number; evidence: string };
export type OpportunityScore = {
  total: number;
  breakdown: {
    explicitBuyingIntent: ScorePart;
    capabilityMatch: ScorePart;
    budgetProfitability: ScorePart;
    freshness: ScorePart;
    competition: ScorePart;
    portfolioRelevance: ScorePart;
    freeApplication: ScorePart;
  };
};

export type ScorableOpportunity = {
  title: string;
  description: string;
  buyer?: string | null;
  postedAt?: string | null;
  deadline?: string | null;
  country?: string | null;
  locationText?: string | null;
  isRemote?: boolean;
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetCurrency?: string | null;
  competitionCount?: number | null;
  competitionLevel?: CompetitionLevel;
  applicationFeeStatus?: ApplicationFeeStatus;
  serviceId?: string | null;
  portfolioMatchType?: "none" | "concept_study" | "approved_client";
  portfolioMatchUrl?: string | null;
  portfolioMatchTitle?: string | null;
};

export function classifyDiscoveryService(text: string): string | null {
  const value = text.toLowerCase();
  const rules: Array<[string, RegExp]> = [
    ["custom-business-app", /\b(custom (business )?app|web app|application development|internal system|customer portal|workflow system)\b/],
    ["cms-crm-website", /\b(cms|crm|salesforce|hubspot|customer relationship|lead management|website integration)\b/],
    ["enquiry-dashboard", /\b(dashboard|reporting portal|lead dashboard|enquiry dashboard|quotation system|quote builder|estimate system)\b/],
    ["online-store", /\b(woocommerce|online store|e-?commerce|shopping cart|product catalogue|checkout)\b/],
    ["wordpress-migration", /\b(migration|migrate|move .*wordpress|content transfer)\b/],
    ["analytics-setup", /\b(analytics|tracking|ga4|google tag manager|conversion events)\b/],
    ["contact-form-setup", /\b(contact form|enquiry form|quote form|form integration)\b/],
    ["mobile-improvements", /\b(mobile (layout|responsive|optimisation|optimization)|responsive fixes)\b/],
    ["homepage-redesign", /\b(homepage redesign|redesign (our |the )?homepage|website redesign|site refresh)\b/],
    ["landing-page", /\b(landing page|campaign page|sales page)\b/],
    ["content-updates", /\b(content updates|copy updates|website content|page updates)\b/],
    ["website-maintenance", /\b(maintenance|plugin updates|wordpress updates|security updates|backups)\b/],
    ["website-management", /\b(website management|managed website|ongoing website support|site management)\b/],
    ["crm-analytics-support", /\b(crm support|analytics support|tracking support|reporting support)\b/],
    ["premium-wordpress", /\b(premium wordpress|advanced wordpress|elementor pro|gutenberg|custom wordpress)\b/],
    ["business-website", /\b(business website|company website|corporate website|website development|web design|website designer|wordpress developer|wordpress website|website build|new website)\b/],
  ];
  return rules.find(([, pattern]) => pattern.test(value))?.[0] || null;
}

export function inferDiscoveryMarket(value: string): { country: string | null; remote: boolean } {
  const text = value.toLowerCase();
  const remote = /\b(remote|work from anywhere|worldwide|fully distributed)\b/.test(text);
  const matches: Array<[string, RegExp]> = [
    ["UK", /\b(uk|united kingdom|england|scotland|wales|northern ireland|london|manchester|birmingham|bristol|leeds)\b/],
    ["SG", /\b(singapore|sg)\b/],
    ["MY", /\b(malaysia|kuala lumpur|selangor|penang|johor|kl)\b/],
    ["AU", /\b(australia|sydney|melbourne|brisbane|perth|adelaide)\b/],
    ["US", /\b(usa|united states|u\.s\.|new york|california|texas|florida|seattle|chicago)\b/],
    ["CA", /\b(canada|toronto|vancouver|montreal|ottawa|calgary)\b/],
  ];
  return { country: matches.find(([, pattern]) => pattern.test(text))?.[0] || null, remote };
}

export function parseExplicitBudget(value: string): { min: number | null; max: number | null; currency: string | null } {
  const text = value.replace(/,/g, "");
  const currencyMatch = text.match(/(USD|US\$|\$|GBP|£|AUD|A\$|CAD|C\$|SGD|S\$|MYR|RM)\s*([0-9]+(?:\.[0-9]{1,2})?)(?:\s*(?:-|to|–|—)\s*(?:USD|US\$|\$|GBP|£|AUD|A\$|CAD|C\$|SGD|S\$|MYR|RM)?\s*([0-9]+(?:\.[0-9]{1,2})?))?/i);
  if (!currencyMatch) return { min: null, max: null, currency: null };
  const token = currencyMatch[1].toUpperCase();
  const currency = token === "£" || token === "GBP" ? "GBP"
    : token === "A$" || token === "AUD" ? "AUD"
    : token === "C$" || token === "CAD" ? "CAD"
    : token === "S$" || token === "SGD" ? "SGD"
    : token === "RM" || token === "MYR" ? "MYR" : "USD";
  const first = Number(currencyMatch[2]);
  const second = currencyMatch[3] ? Number(currencyMatch[3]) : first;
  return { min: Math.min(first, second), max: Math.max(first, second), currency };
}

function intentScore(text: string): ScorePart {
  const explicit = /\b(looking to hire|need a (?:wordpress|web|website)|seeking (?:a |an )?(?:developer|designer|agency)|request for proposal|rfp|submit (?:a )?proposal|budget approved|project brief|looking for (?:a )?(?:wordpress|web|website)|can someone build|need someone to|contractor required|subcontract(?:or|ing)? required)\b/i.test(text);
  const buying = /\b(website|wordpress|redesign|landing page|cms|crm|dashboard|quotation|automation|developer|designer|build|project|rebuild|integrat(?:e|ion)|maintenance)\b/i.test(text);
  const hiring = /\b(hire|freelance|freelancer|contract|project|quote|budget|proposal|rfp|subcontract|looking for|need help|seeking)\b/i.test(text);
  const earned = explicit ? 25 : buying && hiring ? 16 : buying ? 8 : 0;
  return { earned, max: 25, evidence: explicit ? "Explicit project or hiring language is present." : buying && hiring ? "Likely buying language; confirm the buyer's intent." : buying ? "Capability keywords are present, but buying intent is not explicit." : "No clear buying intent detected." };
}

function capabilityScore(serviceId: string | null | undefined, text: string): ScorePart {
  if (!serviceId) return { earned: 0, max: 20, evidence: "No reliable service match; select one after review." };
  const service = getCustomServiceInterest(serviceId);
  if (!service) return { earned: 0, max: 20, evidence: "Service id is not in the approved Bennie Studio catalogue." };
  const tokens = [service.name, ...service.scope].map((item) => item.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3)).flat();
  const hits = [...new Set(tokens)].filter((token) => text.includes(token)).length;
  const earned = Math.min(20, hits >= 3 ? 20 : hits === 2 ? 16 : hits === 1 ? 12 : 8);
  return { earned, max: 20, evidence: "Matched service: " + service.name + ". " + hits + " scope keywords found." };
}

function budgetScore(item: ScorableOpportunity, serviceId: string | null | undefined): ScorePart {
  const service = serviceId ? getCustomServiceInterest(serviceId) : null;
  if (item.budgetMin == null && item.budgetMax == null) return { earned: 7.5, max: 15, evidence: "Buyer budget not stated; neutral score, verify before proposal." };
  if (!service) return { earned: 5, max: 15, evidence: "Budget recorded, but no matching service price guide is selected." };
  const price = service.prices.INTL;
  if (price.quoteOnly || price.from == null) return { earned: 7.5, max: 15, evidence: "Service requires discovery pricing; no profitability conclusion made." };
  if (item.budgetCurrency && item.budgetCurrency.toUpperCase() !== "USD") return { earned: 7.5, max: 15, evidence: "Buyer budget uses " + item.budgetCurrency + "; no FX conversion is performed." };
  const max = item.budgetMax ?? item.budgetMin ?? 0;
  const min = item.budgetMin ?? item.budgetMax ?? 0;
  if (max >= price.from && (price.to == null || min <= price.to)) return { earned: 15, max: 15, evidence: "Stated USD budget overlaps the service's USD guide range." };
  if (max >= price.from * 0.75) return { earned: 8, max: 15, evidence: "Stated budget is below or near the service guide; confirm scope and margin." };
  return { earned: 0, max: 15, evidence: "Stated budget appears below the service's USD guide range." };
}

function freshnessScore(postedAt: string | null | undefined, now: Date): ScorePart {
  if (!postedAt) return { earned: 0, max: 15, evidence: "Posting date is not known; freshness has not been assumed." };
  const time = Date.parse(postedAt);
  if (!Number.isFinite(time) || time > now.getTime() + 60 * 60_000) return { earned: 0, max: 15, evidence: "Posting date is invalid or unexpectedly in the future." };
  const ageHours = Math.max(0, (now.getTime() - time) / 3_600_000);
  if (ageHours <= 24) return { earned: 15, max: 15, evidence: "Posted within the latest 24 hours." };
  if (ageHours <= 72) return { earned: 10, max: 15, evidence: "Posted within the last 3 days." };
  if (ageHours <= 168) return { earned: 6, max: 15, evidence: "Posted within the 7-day fallback window." };
  return { earned: 0, max: 15, evidence: "Outside the 7-day discovery window." };
}

function competitionScore(count: number | null | undefined, level: CompetitionLevel | undefined): ScorePart {
  if (typeof count === "number" && Number.isFinite(count) && count >= 0) {
    const earned = count <= 2 ? 10 : count <= 5 ? 8 : count <= 10 ? 5 : 2;
    return { earned, max: 10, evidence: "Operator-recorded competing applications: " + count + "." };
  }
  if (level === "low") return { earned: 10, max: 10, evidence: "Competition manually assessed as low." };
  if (level === "medium") return { earned: 6, max: 10, evidence: "Competition manually assessed as medium." };
  if (level === "high") return { earned: 2, max: 10, evidence: "Competition manually assessed as high." };
  return { earned: 5, max: 10, evidence: "Competition unknown; neutral score, not estimated." };
}

function portfolioScore(item: ScorableOpportunity): ScorePart {
  if (item.portfolioMatchType === "approved_client" && item.portfolioMatchUrl) return { earned: 10, max: 10, evidence: "Operator linked an approved client portfolio reference." };
  if (item.portfolioMatchType === "concept_study" && item.portfolioMatchTitle) return { earned: 4, max: 10, evidence: "Related design concept: " + item.portfolioMatchTitle + ". This is a concept study, not client-work proof." };
  const service = item.serviceId ? getCustomServiceInterest(item.serviceId) : null;
  if (service) {
    const match = WORK_SAMPLES.find((sample) => (sample.services || []).some((label) => {
      const lower = label.toLowerCase();
      return service.name.toLowerCase().includes(lower) || lower.includes(service.name.toLowerCase());
    }));
    if (match) return { earned: 4, max: 10, evidence: "Related concept study: " + match.title + ". Not a commissioned client reference." };
  }
  return { earned: 0, max: 10, evidence: "No approved portfolio match selected." };
}

function freeApplicationScore(status: ApplicationFeeStatus | undefined): ScorePart {
  return status === "free"
    ? { earned: 5, max: 5, evidence: "Application is explicitly confirmed as free." }
    : { earned: 0, max: 5, evidence: status === "paid" ? "Application fee is recorded as paid/credit-based." : "Application cost is unknown; not treated as free." };
}

export function scoreProject(item: ScorableOpportunity, now = new Date()): OpportunityScore {
  const text = [item.title, item.description, item.locationText, item.buyer].filter(Boolean).join(" ").toLowerCase();
  const breakdown = {
    explicitBuyingIntent: intentScore(text),
    capabilityMatch: capabilityScore(item.serviceId, text),
    budgetProfitability: budgetScore(item, item.serviceId),
    freshness: freshnessScore(item.postedAt, now),
    competition: competitionScore(item.competitionCount, item.competitionLevel),
    portfolioRelevance: portfolioScore(item),
    freeApplication: freeApplicationScore(item.applicationFeeStatus),
  };
  const total = Math.round(Object.values(breakdown).reduce((sum, part) => sum + part.earned, 0));
  return { total: Math.min(100, Math.max(0, total)), breakdown };
}

export function recommendService(text: string): { serviceId: string | null; confidence: "high" | "medium" | "none" } {
  const serviceId = classifyDiscoveryService(text);
  if (!serviceId) return { serviceId: null, confidence: "none" };
  const value = text.toLowerCase();
  const service = getCustomServiceInterest(serviceId);
  const keywords = service ? [service.name, ...service.scope] : [];
  const hits = new Set(keywords.flatMap((item) => item.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3)).filter((token) => value.includes(token)));
  return { serviceId, confidence: hits.size >= 3 ? "high" : "medium" };
}

export function recommendedPrice(serviceId: string | null): { min: number | null; max: number | null; currency: "USD"; label: string; effortMin: number | null; effortMax: number | null } {
  const service = serviceId ? getCustomServiceInterest(serviceId) : null;
  if (!service) return { min: null, max: null, currency: "USD", label: "Select a service to view guide pricing", effortMin: null, effortMax: null };
  const price = service.prices.INTL;
  const effort = estimatedEffort(service.id);
  return {
    min: price.from ?? null,
    max: price.to ?? null,
    currency: "USD",
    label: formatCustomServicePrice(service, "INTL"),
    effortMin: effort.min,
    effortMax: effort.max,
  };
}

export function buildPersonalizedProposal(item: {
  title: string; buyer?: string | null; description: string; serviceId?: string | null;
  recommendedPriceMin?: number | null; recommendedPriceMax?: number | null;
  budgetMin?: number | null; budgetMax?: number | null; budgetCurrency?: string | null;
}): string {
  const service = item.serviceId ? getCustomServiceInterest(item.serviceId) : null;
  const buyerGreeting = item.buyer?.trim() ? "Hello " + item.buyer.trim() + "," : "Hello,";
  const price = item.recommendedPriceMin == null ? "Pricing to be confirmed after reviewing the full requirements."
    : item.recommendedPriceMax == null ? "Guide pricing: from USD " + item.recommendedPriceMin.toLocaleString("en-US") + "."
    : "Guide pricing: USD " + item.recommendedPriceMin.toLocaleString("en-US") + "–" + item.recommendedPriceMax.toLocaleString("en-US") + ".";
  const scope = service ? service.scope.join("; ") : "I would first clarify the deliverables and acceptance criteria.";
  return [
    buyerGreeting,
    "",
    "I saw your project request: " + item.title + ".",
    "",
    "Based on the request details provided, Bennie Studio may be able to help with " + (service?.name || "the website or workflow work") + ".",
    "The relevant starting scope to discuss is: " + scope + ".",
    "",
    price + " This is a non-binding guide, not a fixed quote. Final scope, timing and exclusions would be agreed in writing.",
    "",
    "A sensible next step is to confirm the required pages or workflows, current platform, integrations, deadline and what success should look like.",
    "",
    "Regards,",
    "Bennie",
    "Bennie Studio",
    "",
    "[Review and personalise this draft before sending. No message has been sent.]",
  ].join("\n");
}

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export const DISCOVERY_CSV_FIELDS = [
  "title", "buyer", "description", "url", "sourceName", "sourceType", "postedAt", "deadline",
  "locationText", "country", "isRemote", "budgetMin", "budgetMax", "budgetCurrency",
  "competitionCount", "competitionLevel", "applicationFeeStatus", "applicationUrl", "applicationMethod",
  "serviceId", "eligibilityStatus", "notes",
] as const;

export function exportOpportunitiesCsv(rows: Array<Record<string, unknown>>): string {
  return [DISCOVERY_CSV_FIELDS.join(","), ...rows.map((row) => DISCOVERY_CSV_FIELDS.map((field) => csvCell(row[field])).join(","))].join("\r\n");
}

export function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const input = content.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); if (row.some((part) => part.trim())) rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(cell.replace(/\r$/, "")); if (row.some((part) => part.trim())) rows.push(row);
  return rows;
}

export function importCsvRows(content: string): Array<Record<string, string>> {
  const rows = parseCsv(content);
  if (rows.length < 2) return [];
  const headers = rows[0].map((header) => header.trim());
  if (!headers.includes("url") || !headers.includes("title")) throw new Error("CSV must include title and url columns.");
  return rows.slice(1, 201).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
}

export function canonicalOpportunityUrl(value: string): string {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) throw new Error("A public HTTP(S) URL is required.");
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref|source)/i.test(key)) url.searchParams.delete(key);
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

export function isPlatformManualOnly(url: string): string | null {
  const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  const blocked: Array<[string, string]> = [
    ["linkedin.com", "LinkedIn automated collection is not enabled; import the listing manually."],
    ["facebook.com", "Facebook automated collection is not enabled; import the listing manually."],
    ["reddit.com", "Reddit collection requires explicit commercial approval; import manually."],
    ["contra.com", "Contra automated crawling is not enabled; import the listing manually."],
    ["peopleperhour.com", "PeoplePerHour has no authorised connector configured; import manually."],
  ];
  const match = blocked.find(([domain]) => hostname === domain || hostname.endsWith("." + domain));
  return match?.[1] || null;
}
