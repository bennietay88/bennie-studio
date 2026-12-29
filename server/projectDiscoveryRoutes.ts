import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fetchPinnedPublic } from "./fetchPinnedPublic.js";
import {
  DISCOVERY_MARKETS,
  OPPORTUNITY_STATUSES,
  buildPersonalizedProposal,
  canonicalOpportunityUrl,
  classifyDiscoveryService,
  inferDiscoveryMarket,
  isPlatformManualOnly,
  parseExplicitBudget,
  recommendPrice,
  recommendService,
  scoreProject,
  type ApplicationFeeStatus,
  type CompetitionLevel,
  type EligibilityStatus,
  type OpportunityStatus,
} from "../src/lib/projectDiscovery.js";

type Statement = { run: (...values: unknown[]) => any; get: (...values: unknown[]) => any; all: (...values: unknown[]) => any[] };
type LocalDb = { exec: (sql: string) => void; prepare: (sql: string) => Statement; close: () => void };
type DbConstructor = new (path: string) => LocalDb;
const require = createRequire(import.meta.url);
const sqlite = require("node:sqlite") as { Database?: DbConstructor; DatabaseSync?: DbConstructor };
const Database = sqlite.Database || sqlite.DatabaseSync;
if (!Database) throw new Error("LOCAL_NODE_SQLITE_REQUIRED");

const uuid = z.string().uuid();
const publicUrl = z.string().url().max(2048).refine((value) => {
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.port; }
  catch { return false; }
});
const dateOrNull = z.string().datetime({ offset: true }).nullable().optional();
const market = z.enum(DISCOVERY_MARKETS).nullable().optional();
const sourceTypes = ["wordpress_jobs", "peopleperhour", "contra", "reddit", "linkedin", "facebook", "public_rfp", "agency_recruitment", "search_results", "job_alert_email", "manual_url"] as const;
const sourceAccessModes = ["rss", "manual_only"] as const;

const manualOpportunitySchema = z.object({
  title: z.string().trim().min(1).max(240),
  buyer: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().max(10000).default(""),
  url: publicUrl,
  sourceName: z.string().trim().min(1).max(120).default("Manual import"),
  sourceType: z.enum(sourceTypes).default("manual_url"),
  sourceUrl: publicUrl.nullable().optional(),
  postedAt: dateOrNull,
  deadline: dateOrNull,
  locationText: z.string().trim().max(240).nullable().optional(),
  country: market,
  isRemote: z.boolean().default(false),
  budgetMin: z.number().finite().min(0).max(100000000).nullable().optional(),
  budgetMax: z.number().finite().min(0).max(100000000).nullable().optional(),
  budgetCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  competitionCount: z.number().int().min(0).max(1000000).nullable().optional(),
  competitionLevel: z.enum(["low", "medium", "high", "unknown"]).default("unknown"),
  applicationFeeStatus: z.enum(["free", "paid", "unknown"]).default("unknown"),
  applicationUrl: publicUrl.nullable().optional(),
  applicationMethod: z.string().trim().max(500).nullable().optional(),
  serviceId: z.string().max(80).nullable().optional(),
  eligibilityStatus: z.enum(["eligible", "review_required", "not_eligible"]).default("review_required"),
  eligibilityNotes: z.string().max(1500).default("Review source terms, buyer requirements, location and application route before applying."),
  portfolioMatchType: z.enum(["none", "concept_study", "approved_client"]).default("none"),
  portfolioMatchTitle: z.string().max(180).nullable().optional(),
  portfolioMatchUrl: publicUrl.nullable().optional(),
  notes: z.string().max(3000).default(""),
}).strict();

const sourceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(["public_rfp", "agency_recruitment"]),
  url: publicUrl,
  confirmPermission: z.literal(true),
}).strict();

const scheduleSchema = z.object({
  enabled: z.boolean(),
  intervalHours: z.number().int().refine((n) => [1, 3, 6, 12, 24].includes(n)),
}).strict();

const editSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  buyer: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().max(10000).optional(),
  postedAt: dateOrNull,
  deadline: dateOrNull,
  locationText: z.string().trim().max(240).nullable().optional(),
  country: market,
  isRemote: z.boolean().optional(),
  budgetMin: z.number().finite().min(0).max(100000000).nullable().optional(),
  budgetMax: z.number().finite().min(0).max(100000000).nullable().optional(),
  budgetCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  competitionCount: z.number().int().min(0).max(1000000).nullable().optional(),
  competitionLevel: z.enum(["low", "medium", "high", "unknown"]).optional(),
  applicationFeeStatus: z.enum(["free", "paid", "unknown"]).optional(),
  applicationUrl: publicUrl.nullable().optional(),
  applicationMethod: z.string().trim().max(500).nullable().optional(),
  serviceId: z.string().max(80).nullable().optional(),
  eligibilityStatus: z.enum(["eligible", "review_required", "not_eligible"]).optional(),
  eligibilityNotes: z.string().max(1500).optional(),
  portfolioMatchType: z.enum(["none", "concept_study", "approved_client"]).optional(),
  portfolioMatchTitle: z.string().max(180).nullable().optional(),
  portfolioMatchUrl: publicUrl.nullable().optional(),
  status: z.enum(OPPORTUNITY_STATUSES).optional(),
  priority: z.boolean().optional(),
  proposalEdited: z.string().max(12000).optional(),
  followUpAt: dateOrNull,
  actualRevenueUsd: z.number().finite().min(0).max(100000000).nullable().optional(),
  lostReason: z.string().max(1000).optional(),
  notes: z.string().max(3000).optional(),
}).strict();

const sourceSeeds = [
  { id: "wordpress-jobs", name: "WordPress Jobs", type: "wordpress_jobs", accessMode: "rss", url: "https://jobs.wordpress.net/feed/", enabled: 1, status: "not_checked", statusMessage: "Public WordPress jobs feed. Robots and feed access are checked before every local fetch." },
  { id: "peopleperhour", name: "PeoplePerHour", type: "peopleperhour", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "No authorised connector/feed configured. Import an alert email or listing manually." },
  { id: "contra", name: "Contra", type: "contra", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "Automated crawler access is not enabled. Import manually from a permitted browser session." },
  { id: "reddit", name: "Reddit", type: "reddit", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "Commercial programmatic access requires Reddit approval. Manual record entry only." },
  { id: "linkedin", name: "LinkedIn", type: "linkedin", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "No crawler, cookie, browser automation or scraping. Use authorised paths or manual import." },
  { id: "facebook", name: "Facebook", type: "facebook", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "No automated collection without Meta permission. Use manual imports." },
  { id: "public-rfp", name: "Public RFP feeds", type: "public_rfp", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "Add a public RSS/Atom feed only when the publisher permits automated feed retrieval." },
  { id: "agency-recruitment", name: "Agency recruitment", type: "agency_recruitment", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "Add an agency-published RSS/Atom feed only when its terms and robots.txt permit access." },
  { id: "search-results", name: "Search results", type: "search_results", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "No automated SERP scraping or paid search API. Import result URLs manually." },
  { id: "job-alert-email", name: "Job alert emails", type: "job_alert_email", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "Import an .eml email or paste an alert. No mailbox polling or email sending." },
  { id: "manual-url", name: "Manual URL import", type: "manual_url", accessMode: "manual_only", url: null, enabled: 0, status: "manual_only", statusMessage: "Paste the original URL and enter only facts you can verify from the page." },
];

function todayIso() { return new Date().toISOString(); }
function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
function cleanText(value: string) { return value.replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim(); }
function decodeXml(value: string) {
  return value.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)));
}
function xmlField(block: string, names: string[]): string {
  for (const name of names) {
    const cdata = block.match(new RegExp("<" + name + "(?:\\s+[^>]*)?>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*<\\/" + name + ">", "i"));
    if (cdata) return cleanText(decodeXml(cdata[1])).slice(0, 8000);
    const tag = block.match(new RegExp("<" + name + "(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/" + name + ">", "i"));
    if (tag) return cleanText(decodeXml(tag[1])).slice(0, 8000);
  }
  return "";
}

export function parsePublicFeed(xml: string, feedUrl: string) {
  if (xml.length > 3_500_000) throw new Error("FEED_TOO_LARGE");
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((match) => match[2]).slice(0, 300);
  const entries = [];
  for (const block of blocks) {
    const title = xmlField(block, ["title"]);
    const description = xmlField(block, ["content:encoded", "content", "description", "summary"]);
    const linkText = xmlField(block, ["link", "guid", "id"]);
    const atom = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/i);
    const rawUrl = atom?.[1] || linkText;
    let url = "";
    try { url = canonicalOpportunityUrl(new URL(rawUrl, feedUrl).toString()); } catch { continue; }
    if (!title) continue;
    const rawDate = xmlField(block, ["pubDate", "published", "updated", "dc:date", "date"]);
    const date = rawDate && Number.isFinite(Date.parse(rawDate)) ? new Date(rawDate).toISOString() : null;
    const text = [title, description].filter(Boolean).join("\n");
    const service = recommendService(text);
    if (!service.serviceId) continue;
    const location = inferDiscoveryMarket(text);
    const budget = parseExplicitBudget(text);
    const deadlineText = text.match(/\b(?:deadline|closing date|closes)\s*[:\-]?\s*([A-Z0-9 ,/\-]{6,40})/i)?.[1] || "";
    const deadlineDate = deadlineText && Date.parse(deadlineText) ? new Date(deadlineText).toISOString() : null;
    entries.push({
      title: title.slice(0, 240), description: description.slice(0, 10000), url,
      postedAt: date, deadline: deadlineDate, locationText: null, country: location.country,
      isRemote: location.remote, budgetMin: budget.min, budgetMax: budget.max, budgetCurrency: budget.currency,
      serviceId: service.serviceId, buyer: null, sourceUrl: feedUrl,
    });
  }
  return entries;
}

function createDatabase(dir: string, ownerId: string): LocalDb {
  if (!Database) throw new Error("LOCAL_NODE_SQLITE_REQUIRED");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { chmodSync(dir, 0o700); } catch { /* Existing private directory remains usable. */ }
  const file = join(dir, "project-discovery-" + ownerId + ".sqlite");
  const db = new Database(file);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, access_mode TEXT NOT NULL,
      url TEXT, enabled INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, status_message TEXT NOT NULL,
      last_checked_at TEXT, last_success_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY, canonical_url TEXT NOT NULL UNIQUE, fingerprint TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL, buyer TEXT, description TEXT NOT NULL, url TEXT NOT NULL,
      source_id TEXT, source_name TEXT NOT NULL, source_type TEXT NOT NULL, source_url TEXT,
      posted_at TEXT, deadline TEXT, location_text TEXT, country TEXT, is_remote INTEGER NOT NULL DEFAULT 0,
      budget_min REAL, budget_max REAL, budget_currency TEXT, competition_count INTEGER,
      competition_level TEXT NOT NULL DEFAULT 'unknown', application_fee_status TEXT NOT NULL DEFAULT 'unknown',
      application_url TEXT, application_method TEXT, service_id TEXT, eligibility_status TEXT NOT NULL DEFAULT 'review_required',
      eligibility_notes TEXT NOT NULL DEFAULT '', portfolio_match_type TEXT NOT NULL DEFAULT 'none',
      portfolio_match_title TEXT, portfolio_match_url TEXT, score INTEGER NOT NULL DEFAULT 0,
      score_breakdown_json TEXT NOT NULL DEFAULT '{}', recommended_price_min REAL, recommended_price_max REAL,
      recommended_price_currency TEXT NOT NULL DEFAULT 'USD', recommended_price_label TEXT NOT NULL DEFAULT '',
      effort_hours_min INTEGER, effort_hours_max INTEGER, status TEXT NOT NULL DEFAULT 'discovered',
      priority INTEGER NOT NULL DEFAULT 0, proposal_draft TEXT NOT NULL DEFAULT '', proposal_edited TEXT NOT NULL DEFAULT '',
      applied_at TEXT, follow_up_at TEXT, won_at TEXT, actual_revenue_usd REAL, lost_reason TEXT,
      notes TEXT NOT NULL DEFAULT '', last_checked_at TEXT, expired_reason TEXT, imported_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS opportunities_status_posted ON opportunities(status, posted_at DESC);
    CREATE INDEX IF NOT EXISTS opportunities_score ON opportunities(score DESC);
    CREATE INDEX IF NOT EXISTS opportunities_source ON opportunities(source_type, source_name);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL);
    PRAGMA user_version=1;
  `);
  const now = todayIso();
  const insert = db.prepare("INSERT OR IGNORE INTO sources (id,name,type,access_mode,url,enabled,status,status_message,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)");
  for (const source of sourceSeeds) insert.run(source.id, source.name, source.type, source.accessMode, source.url, source.enabled, source.status, source.statusMessage, now, now);
  return db;
}

function parseJson(value: unknown, fallback: any) {
  try { return typeof value === "string" ? JSON.parse(value) : fallback; } catch { return fallback; }
}
function rowObject(row: any) {
  return {
    ...row,
    isRemote: Boolean(row.is_remote),
    priority: Boolean(row.priority),
    scoreBreakdown: parseJson(row.score_breakdown_json, {}),
    appliedAt: row.applied_at,
    followUpAt: row.follow_up_at,
    wonAt: row.won_at,
    sourceUrl: row.source_url,
    sourceId: row.source_id,
    sourceName: row.source_name,
    sourceType: row.source_type,
    postedAt: row.posted_at,
    deadline: row.deadline,
    locationText: row.location_text,
    budgetMin: row.budget_min,
    budgetMax: row.budget_max,
    budgetCurrency: row.budget_currency,
    competitionCount: row.competition_count,
    competitionLevel: row.competition_level,
    applicationFeeStatus: row.application_fee_status,
    applicationUrl: row.application_url,
    applicationMethod: row.application_method,
    serviceId: row.service_id,
    eligibilityStatus: row.eligibility_status,
    eligibilityNotes: row.eligibility_notes,
    portfolioMatchType: row.portfolio_match_type,
    portfolioMatchTitle: row.portfolio_match_title,
    portfolioMatchUrl: row.portfolio_match_url,
    actualRevenueUsd: row.actual_revenue_usd,
    recommendedPriceMin: row.recommended_price_min,
    recommendedPriceMax: row.recommended_price_max,
    recommendedPriceCurrency: row.recommended_price_currency,
    recommendedPriceLabel: row.recommended_price_label,
    effortHoursMin: row.effort_hours_min,
    effortHoursMax: row.effort_hours_max,
    proposalDraft: row.proposal_draft,
    proposalEdited: row.proposal_edited,
    lostReason: row.lost_reason,
    expiredReason: row.expired_reason,
  };
}

function upsertOpportunity(db: LocalDb, input: z.infer<typeof manualOpportunitySchema>, sourceId: string | null, now = new Date()) {
  const canonicalUrl = canonicalOpportunityUrl(input.url);
  const normalized = (input.title + " " + input.description).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const fingerprint = hash(normalized + "|" + canonicalUrl);
  const existing = db.prepare("SELECT id FROM opportunities WHERE canonical_url=? OR fingerprint=?").get(canonicalUrl, fingerprint) as any;
  if (existing) {
    db.prepare("UPDATE opportunities SET last_checked_at=?, updated_at=? WHERE id=?").run(now.toISOString(), now.toISOString(), existing.id);
    return { id: existing.id as string, inserted: false };
  }
  const recommended = recommendPrice(input.serviceId || null);
  const score = scoreProject({
    ...input,
    portfolioMatchType: input.portfolioMatchType,
    portfolioMatchTitle: input.portfolioMatchTitle,
    portfolioMatchUrl: input.portfolioMatchUrl,
  }, now);
  const id = randomUUID();
  const proposal = buildPersonalizedProposal({
    title: input.title, buyer: input.buyer, description: input.description, serviceId: input.serviceId,
    recommendedPriceMin: recommended.min, recommendedPriceMax: recommended.max,
    budgetMin: input.budgetMin, budgetMax: input.budgetMax, budgetCurrency: input.budgetCurrency,
  });
  const values = [
    id, canonicalUrl, fingerprint, input.title, input.buyer || null, input.description, input.url,
    sourceId, input.sourceName, input.sourceType, input.sourceUrl || null, input.postedAt || null, input.deadline || null,
    input.locationText || null, input.country || null, input.isRemote ? 1 : 0, input.budgetMin ?? null, input.budgetMax ?? null,
    input.budgetCurrency || null, input.competitionCount ?? null, input.competitionLevel || "unknown", input.applicationFeeStatus || "unknown",
    input.applicationUrl || null, input.applicationMethod || null, input.serviceId || null, input.eligibilityStatus || "review_required",
    input.eligibilityNotes || "Verify original source, location, budget and application permissions.", input.portfolioMatchType || "none",
    input.portfolioMatchTitle || null, input.portfolioMatchUrl || null, score.total, JSON.stringify(score.breakdown),
    recommended.min, recommended.max, recommended.currency, recommended.label, recommended.effortMin, recommended.effortMax,
    "discovered", 0, proposal, proposal, null, null, null, null, "", input.notes || "", now.toISOString(), null, now.toISOString(), now.toISOString(),
  ];
  db.prepare(`INSERT INTO opportunities (
    id,canonical_url,fingerprint,title,buyer,description,url,source_id,source_name,source_type,source_url,posted_at,deadline,
    location_text,country,is_remote,budget_min,budget_max,budget_currency,competition_count,competition_level,application_fee_status,
    application_url,application_method,service_id,eligibility_status,eligibility_notes,portfolio_match_type,portfolio_match_title,
    portfolio_match_url,score,score_breakdown_json,recommended_price_min,recommended_price_max,recommended_price_currency,
    recommended_price_label,effort_hours_min,effort_hours_max,status,priority,proposal_draft,proposal_edited,applied_at,
    follow_up_at,won_at,actual_revenue_usd,lost_reason,notes,last_checked_at,expired_reason,imported_at,updated_at
  ) VALUES (${values.map(() => "?").join(",")})`).run(...values);
  return { id, inserted: true };
}

async function fetchWithRedirects(url: string, method: "GET" | "HEAD" = "GET", budgetMs = 10000) {
  const started = Date.now();
  let current = url;
  for (let hop = 0; hop <= 3; hop++) {
    const parsed = new URL(current);
    if (isPlatformManualOnly(current)) throw new Error("SOURCE_MANUAL_ONLY");
    const remaining = budgetMs - (Date.now() - started);
    if (remaining <= 0) throw new Error("SOURCE_TIMEOUT");
    const response = await fetchPinnedPublic(current, method, Math.min(5000, remaining));
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) throw new Error("INVALID_REDIRECT");
      const next = new URL(location, current);
      if (next.hostname !== parsed.hostname) throw new Error("CROSS_HOST_REDIRECT_REQUIRES_SOURCE_REVIEW");
      current = next.toString();
      continue;
    }
    return { response, finalUrl: current };
  }
  throw new Error("TOO_MANY_REDIRECTS");
}

function robotsAllows(robotsText: string, pathname: string, agent = "BennieStudioProjectDiscovery"): boolean {
  const lines = robotsText.split(/\r?\n/).map((line) => line.split("#")[0].trim()).filter(Boolean);
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = [];
  let current: { agents: string[]; rules: Array<{ allow: boolean; path: string }> } | null = null;
  for (const line of lines) {
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase(), value = match[2].trim();
    if (key === "user-agent") {
      if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
    } else if (key === "allow" || key === "disallow") {
      if (current && value) current.rules.push({ allow: key === "allow", path: value });
    }
  }
  const relevant = groups.filter((group) => group.agents.some((name) => name === "*" || agent.toLowerCase().includes(name))).flatMap((group) => group.rules);
  const matches = relevant.filter((rule) => {
    const anchored = rule.path.endsWith("$");
    const rawPath = anchored ? rule.path.slice(0, -1) : rule.path;
    const escaped = rawPath.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    try { return new RegExp("^" + escaped + (anchored ? "$" : "")).test(pathname); } catch { return false; }
  }).sort((a, b) => b.path.length - a.path.length);
  return !matches.length || matches[0].allow;
}

async function checkRobots(url: string): Promise<{ allowed: boolean; reason: string }> {
  const parsed = new URL(url);
  const robotsUrl = new URL("/robots.txt", parsed.origin).toString();
  try {
    const { response } = await fetchWithRedirects(robotsUrl, "GET", 5000);
    if (response.status === 404) return { allowed: true, reason: "No robots.txt policy file was found." };
    if (!response.ok) return { allowed: false, reason: "robots.txt returned HTTP " + response.status + "; automated fetch paused." };
    const text = await response.text();
    return robotsAllows(text, parsed.pathname)
      ? { allowed: true, reason: "robots.txt permits this feed path." }
      : { allowed: false, reason: "robots.txt disallows this feed path." };
  } catch (error) {
    return { allowed: false, reason: error instanceof Error && error.message === "SOURCE_MANUAL_ONLY" ? error.message : "robots.txt could not be verified; use manual import." };
  }
}

async function fetchPermittedFeed(url: string) {
  const permission = await checkRobots(url);
  if (!permission.allowed) throw new Error(permission.reason);
  const { response, finalUrl } = await fetchWithRedirects(url, "GET", 12000);
  if (!response.ok) throw new Error("Feed returned HTTP " + response.status + ".");
  const contentType = response.headers.get("content-type") || "";
  if (!/(rss|atom|xml|text\/plain)/i.test(contentType)) throw new Error("Source did not return an RSS/Atom/XML document.");
  const body = await response.text();
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(body)) throw new Error("Feed format was not recognised.");
  return { body, finalUrl };
}

function sourceRows(db: LocalDb) {
  return db.prepare("SELECT * FROM sources ORDER BY name").all().map((row: any) => ({
    ...row, enabled: Boolean(row.enabled), accessMode: row.access_mode,
    lastCheckedAt: row.last_checked_at, lastSuccessAt: row.last_success_at, statusMessage: row.status_message,
  }));
}

function updateSource(db: LocalDb, id: string, values: Record<string, unknown>) {
  db.prepare("UPDATE sources SET name=?,type=?,access_mode=?,url=?,enabled=?,status=?,status_message=?,last_checked_at=?,last_success_at=?,updated_at=? WHERE id=?")
    .run(values.name, values.type, values.accessMode, values.url, values.enabled ? 1 : 0, values.status, values.statusMessage,
      values.lastCheckedAt ?? null, values.lastSuccessAt ?? null, todayIso(), id);
}

function addSource(db: LocalDb, input: z.infer<typeof sourceSchema>) {
  const url = canonicalOpportunityUrl(input.url);
  if (isPlatformManualOnly(url)) throw new Error("This platform is manual-import only. Add the link as an opportunity instead.");
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Public HTTP(S) RSS feed required.");
  const id = randomUUID(), now = todayIso();
  db.prepare("INSERT INTO sources (id,name,type,access_mode,url,enabled,status,status_message,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(id, input.name, input.type, "rss", url, 1, "not_checked",
      "Publisher permission has been confirmed by the operator. robots.txt and RSS format will still be checked on every fetch.", now, now);
  return id;
}

function listOpportunities(db: LocalDb) {
  return db.prepare("SELECT * FROM opportunities ORDER BY CASE WHEN status='follow_up' THEN 0 WHEN status='proposal_ready' THEN 1 WHEN status='discovered' THEN 2 ELSE 3 END, score DESC, COALESCE(posted_at, imported_at) DESC").all().map(rowObject);
}

function updateOpportunity(db: LocalDb, id: string, patch: Record<string, unknown>) {
  const old = db.prepare("SELECT * FROM opportunities WHERE id=?").get(id) as any;
  if (!old) throw new Error("Opportunity not found.");
  const current = rowObject(old);
  const merged: any = { ...current, ...patch };
  if (patch.status === "applied" && !current.appliedAt) merged.appliedAt = todayIso();
  if (patch.status === "won" && !current.wonAt) merged.wonAt = todayIso();
  if (patch.status === "follow_up" && !merged.followUpAt) throw new Error("Set a follow-up reminder date before moving this item to Follow-ups.");
  if (merged.budgetMin != null && merged.budgetMax != null && merged.budgetMin > merged.budgetMax) throw new Error("Budget minimum must not exceed maximum.");
  const recommended = recommendPrice(merged.serviceId || null);
  const score = scoreProject({
    ...merged,
    portfolioMatchType: merged.portfolioMatchType,
    portfolioMatchTitle: merged.portfolioMatchTitle,
    portfolioMatchUrl: merged.portfolioMatchUrl,
  });
  const fields: Array<[string, unknown]> = [
    ["title", merged.title], ["buyer", merged.buyer || null], ["description", merged.description], ["posted_at", merged.postedAt || null],
    ["deadline", merged.deadline || null], ["location_text", merged.locationText || null], ["country", merged.country || null],
    ["is_remote", merged.isRemote ? 1 : 0], ["budget_min", merged.budgetMin ?? null], ["budget_max", merged.budgetMax ?? null],
    ["budget_currency", merged.budgetCurrency || null], ["competition_count", merged.competitionCount ?? null],
    ["competition_level", merged.competitionLevel || "unknown"], ["application_fee_status", merged.applicationFeeStatus || "unknown"],
    ["application_url", merged.applicationUrl || null], ["application_method", merged.applicationMethod || null],
    ["service_id", merged.serviceId || null], ["eligibility_status", merged.eligibilityStatus || "review_required"],
    ["eligibility_notes", merged.eligibilityNotes || ""], ["portfolio_match_type", merged.portfolioMatchType || "none"],
    ["portfolio_match_title", merged.portfolioMatchTitle || null], ["portfolio_match_url", merged.portfolioMatchUrl || null],
    ["score", score.total], ["score_breakdown_json", JSON.stringify(score.breakdown)], ["recommended_price_min", recommended.min],
    ["recommended_price_max", recommended.max], ["recommended_price_currency", recommended.currency],
    ["recommended_price_label", recommended.label], ["effort_hours_min", recommended.effortMin], ["effort_hours_max", recommended.effortMax],
    ["status", merged.status], ["priority", merged.priority ? 1 : 0], ["proposal_edited", merged.proposalEdited || ""],
    ["applied_at", merged.appliedAt || null], ["follow_up_at", merged.followUpAt || null], ["won_at", merged.wonAt || null],
    ["actual_revenue_usd", merged.actualRevenueUsd ?? null], ["lost_reason", merged.lostReason || ""],
    ["notes", merged.notes || ""], ["updated_at", todayIso()],
  ];
  db.prepare("UPDATE opportunities SET " + fields.map(([name]) => name + "=?").join(",") + " WHERE id=?").run(...fields.map(([, value]) => value), id);
  return rowObject(db.prepare("SELECT * FROM opportunities WHERE id=?").get(id));
}

function reconcileExpired(db: LocalDb) {
  const now = todayIso();
  const expired = db.prepare("SELECT id FROM opportunities WHERE status NOT IN ('won','lost','archived','expired') AND deadline IS NOT NULL AND deadline < ?").all(now) as Array<{id:string}>;
  for (const row of expired) db.prepare("UPDATE opportunities SET status='expired',expired_reason='The recorded project deadline has passed.',updated_at=? WHERE id=?").run(now, row.id);
}

async function checkStaleListings(db: LocalDb) {
  const now = Date.now();
  const rows = db.prepare("SELECT id,url,source_url,last_checked_at FROM opportunities WHERE status IN ('discovered','proposal_ready') AND source_type IN ('wordpress_jobs','public_rfp','agency_recruitment') AND source_url IS NOT NULL ORDER BY COALESCE(last_checked_at,'1970-01-01') ASC LIMIT 20").all() as any[];
  for (const row of rows) {
    if (row.last_checked_at && now - Date.parse(row.last_checked_at) < 24 * 60 * 60_000) continue;
    try {
      const source = new URL(row.source_url), target = new URL(row.url);
      if (source.hostname !== target.hostname) continue;
      const permission = await checkRobots(row.url);
      if (!permission.allowed) continue;
      const { response } = await fetchWithRedirects(row.url, "HEAD", 4000);
      if ([404, 410].includes(response.status)) {
        db.prepare("UPDATE opportunities SET status='expired',expired_reason='Original listing returned HTTP '||?||'.',last_checked_at=?,updated_at=? WHERE id=?")
          .run(response.status, todayIso(), todayIso(), row.id);
      } else {
        db.prepare("UPDATE opportunities SET last_checked_at=?,updated_at=? WHERE id=?").run(todayIso(), todayIso(), row.id);
      }
    } catch {
      // An inaccessible page is not proof that a listing is expired.
    }
  }
}

function getSetting(db: LocalDb, key: string, fallback: unknown) {
  const row = db.prepare("SELECT value_json FROM settings WHERE key=?").get(key) as any;
  return row ? parseJson(row.value_json, fallback) : fallback;
}
function setSetting(db: LocalDb, key: string, value: unknown) {
  db.prepare("INSERT INTO settings (key,value_json,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at")
    .run(key, JSON.stringify(value), todayIso());
}
function analytics(db: LocalDb) {
  const rows = db.prepare("SELECT source_name,source_type,status,actual_revenue_usd FROM opportunities").all() as any[];
  const grouped = new Map<string, { sourceName: string; sourceType: string; opportunities: number; applied: number; won: number; lost: number; revenueUsd: number }>();
  for (const row of rows) {
    const key = row.source_type + "|" + row.source_name;
    const item = grouped.get(key) || { sourceName: row.source_name, sourceType: row.source_type, opportunities: 0, applied: 0, won: 0, lost: 0, revenueUsd: 0 };
    item.opportunities++;
    if (["applied", "follow_up", "won", "lost"].includes(row.status)) item.applied++;
    if (row.status === "won") { item.won++; item.revenueUsd += Number(row.actual_revenue_usd || 0); }
    if (row.status === "lost") item.lost++;
    grouped.set(key, item);
  }
  return [...grouped.values()].map((item) => ({
    ...item, conversionRate: item.applied ? Math.round(item.won / item.applied * 1000) / 10 : 0,
  })).sort((a, b) => b.revenueUsd - a.revenueUsd);
}

function storeStats(opportunities: any[]) {
  const now = Date.now(), day = 24 * 60 * 60_000, week = 7 * day;
  return {
    today: opportunities.filter((item) => item.postedAt && now - Date.parse(item.postedAt) >= 0 && now - Date.parse(item.postedAt) <= day && !["archived","expired","lost"].includes(item.status)).length,
    priority: opportunities.filter((item) => (item.priority || item.score >= 70) && !["applied","follow_up","won","lost","archived","expired"].includes(item.status)).length,
    proposal: opportunities.filter((item) => item.status === "proposal_ready").length,
    applied: opportunities.filter((item) => ["applied","follow_up"].includes(item.status)).length,
    followupsDue: opportunities.filter((item) => item.status === "follow_up" && item.followUpAt && Date.parse(item.followUpAt) <= now).length,
    won: opportunities.filter((item) => item.status === "won").length,
    lost: opportunities.filter((item) => item.status === "lost").length,
    archived: opportunities.filter((item) => ["archived","expired"].includes(item.status)).length,
    week: opportunities.filter((item) => item.postedAt && now - Date.parse(item.postedAt) >= 0 && now - Date.parse(item.postedAt) <= week).length,
  };
}

function makeManualInput(value: z.infer<typeof manualOpportunitySchema>, now = new Date()) {
  const serviceId = value.serviceId || recommendService(value.title + " " + value.description).serviceId;
  const location = inferDiscoveryMarket([value.locationText, value.country].filter(Boolean).join(" "));
  return manualOpportunitySchema.parse({
    ...value, serviceId, isRemote: Boolean(value.isRemote || location.remote),
    country: value.country || location.country,
    sourceUrl: value.sourceUrl || null,
    eligibilityStatus: value.eligibilityStatus || "review_required",
    eligibilityNotes: value.eligibilityNotes || "Manual import. Verify the buyer's requirements, eligibility and response route.",
  });
}

function addFeedEntry(db: LocalDb, source: any, entry: any, now: Date) {
  const targetText = [entry.title, entry.description, entry.locationText].filter(Boolean).join(" ");
  const service = recommendService(targetText);
  if (!service.serviceId) return { inserted: false, reason: "service_mismatch" };
  const location = inferDiscoveryMarket([entry.locationText, entry.country, targetText].filter(Boolean).join(" "));
  if (location.country && !DISCOVERY_MARKETS.includes(location.country) && !location.remote) return { inserted: false, reason: "outside_target_markets" };
  if (!location.country && !location.remote && !entry.country) {
    // Keep ambiguous location for operator review rather than inventing eligibility.
  }
  const budget = { min: entry.budgetMin ?? null, max: entry.budgetMax ?? null, currency: entry.budgetCurrency ?? null };
  const value = manualOpportunitySchema.parse({
    title: entry.title, buyer: entry.buyer ?? null, description: entry.description || "",
    url: entry.url, sourceName: source.name, sourceType: source.type, sourceUrl: source.url,
    postedAt: entry.postedAt, deadline: entry.deadline, locationText: entry.locationText,
    country: entry.country || location.country, isRemote: entry.isRemote || location.remote,
    budgetMin: budget.min, budgetMax: budget.max, budgetCurrency: budget.currency,
    competitionCount: null, competitionLevel: "unknown", applicationFeeStatus: "unknown",
    applicationUrl: null, applicationMethod: null, serviceId: service.serviceId,
    eligibilityStatus: "review_required", eligibilityNotes: location.country || location.remote
      ? "Target market detected. Confirm source terms, buyer location, eligibility and application cost."
      : "Location is unknown. Confirm that the buyer is in a target market or remote-eligible.",
    portfolioMatchType: "none", notes: "Discovered from a public RSS/Atom feed. Review original listing before using any information.",
  });
  return upsertOpportunity(db, value, source.id, now);
}

function readBodyText(raw: string) {
  return raw.replace(/\r/g, "").split(/\n\s*\n/).slice(1).join("\n\n")
    .replace(/Content-Transfer-Encoding:[^\n]+/gi, "")
    .replace(/--[-A-Za-z0-9_=]+--?/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/=\r?\n/g, "")
    .replace(/=([\da-f]{2})/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\s+/g, " ").trim().slice(0, 10000);
}

async function runDiscovery(dir: string, ownerId: string, scheduled = false) {
  const db = createDatabase(dir, ownerId);
  try {
    reconcileExpired(db);
    const sources = sourceRows(db).filter((source: any) => source.enabled && source.access_mode === "rss" && source.url);
    const candidates: any[] = [], sourceResults: any[] = [];
    for (const source of sources.slice(0, 12)) {
      if (isPlatformManualOnly(source.url)) {
        updateSource(db, source.id, { ...source, status: "manual_only", statusMessage: isPlatformManualOnly(source.url), lastCheckedAt: todayIso(), lastSuccessAt: source.lastSuccessAt });
        sourceResults.push({ id: source.id, name: source.name, status: "manual_only", message: isPlatformManualOnly(source.url) });
        continue;
      }
      try {
        const { body, finalUrl } = await fetchPermittedFeed(source.url);
        const entries = parsePublicFeed(body, finalUrl);
        candidates.push(...entries.map((entry: any) => ({ entry, source })));
        updateSource(db, source.id, { ...source, url: finalUrl, status: "available", statusMessage: entries.length + " relevant feed entries checked.", lastCheckedAt: todayIso(), lastSuccessAt: todayIso() });
        sourceResults.push({ id: source.id, name: source.name, status: "available", entries: entries.length });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Feed unavailable.";
        updateSource(db, source.id, { ...source, status: message.includes("robots.txt") || message.includes("manual") || message.includes("permission") ? "blocked" : "unavailable", statusMessage: message, lastCheckedAt: todayIso(), lastSuccessAt: source.lastSuccessAt });
        sourceResults.push({ id: source.id, name: source.name, status: "unavailable", message });
      }
    }
    const now = new Date();
    const within24 = candidates.filter(({ entry }) => entry.postedAt && now.getTime() - Date.parse(entry.postedAt) <= 24 * 60 * 60_000 && now.getTime() - Date.parse(entry.postedAt) >= -60 * 60_000);
    const within7 = candidates.filter(({ entry }) => entry.postedAt && now.getTime() - Date.parse(entry.postedAt) <= 7 * 24 * 60 * 60_000 && now.getTime() - Date.parse(entry.postedAt) >= -60 * 60_000);
    const window = within24.length ? "24h" : "7d";
    const selected = within24.length ? within24 : within7;
    let inserted = 0, duplicates = 0, skipped = 0;
    for (const item of selected) {
      try {
        const result = addFeedEntry(db, item.source, item.entry, now);
        if (result.reason) skipped++;
        else if (result.inserted) inserted++;
        else duplicates++;
      } catch { skipped++; }
    }
    await checkStaleListings(db);
    setSetting(db, "lastDiscovery", { at: todayIso(), window, scheduled, inserted, duplicates, skipped });
    return { window, inserted, duplicates, skipped, sources: sourceResults, checked: candidates.length, fallbackUsed: window === "7d" };
  } finally { db.close(); }
}

function migrateDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function registerProjectDiscoveryRoutes({ app, authenticate, dir = join(homedir(), ".config", "bennie-studio") }: {
  app: Express; authenticate: RequestHandler; dir?: string;
}) {
  let activeRuns = new Set<string>();
  let scheduler: ReturnType<typeof setInterval> | null = null;
  const open = (owner: string) => createDatabase(dir, uuid.parse(owner));
  const base = "/api/project-discovery";

  app.get(base, authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      db = open(req.user.id);
      reconcileExpired(db);
      const opportunities = listOpportunities(db);
      const lastDiscovery = getSetting(db, "lastDiscovery", null);
      const schedule = getSetting(db, "schedule", { enabled: false, intervalHours: 6, lastRunAt: null, nextRunAt: null });
      return res.json({ opportunities, sources: sourceRows(db), schedule, lastDiscovery, stats: storeStats(opportunities), analytics: analytics(db) });
    } catch {
      return res.status(503).json({ error: "Local project discovery database unavailable. Existing records were not changed." });
    } finally { db?.close(); }
  });

  app.post(base + "/discover", authenticate, async (req: any, res) => {
    const owner = uuid.parse(req.user.id);
    if (activeRuns.has(owner)) return res.status(409).json({ error: "Local discovery is already running." });
    activeRuns.add(owner);
    try {
      const result = await runDiscovery(dir, owner, false);
      return res.json({ ...result, message: result.inserted ? "New public feed opportunities saved locally." : "No new eligible feed opportunities. Manual imports remain available." });
    } catch {
      return res.status(503).json({ error: "Local discovery failed. Check source status; no application or message was submitted." });
    } finally { activeRuns.delete(owner); }
  });

  app.post(base + "/import", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      const owner = uuid.parse(req.user.id), rows = z.array(manualOpportunitySchema).max(200).parse(req.body?.rows);
      db = open(owner);
      let inserted = 0, duplicates = 0, rejected = 0;
      for (const row of rows) {
        try {
          const value = makeManualInput(row);
          const platformRestriction = isPlatformManualOnly(value.url);
          if (platformRestriction && value.sourceType !== "linkedin" && value.sourceType !== "facebook" && value.sourceType !== "reddit" && value.sourceType !== "contra" && value.sourceType !== "peopleperhour") {
            value.eligibilityNotes = platformRestriction;
          }
          const result = upsertOpportunity(db, value, null);
          if (result.inserted) inserted++; else duplicates++;
        } catch { rejected++; }
      }
      return res.json({ inserted, duplicates, rejected, total: rows.length, opportunities: listOpportunities(db) });
    } catch (error) {
      return res.status(400).json({ error: error instanceof z.ZodError ? "Invalid manual import. Review the title, source URL, dates and allowed fields." : error instanceof Error ? error.message : "Manual import failed." });
    } finally { db?.close(); }
  });

  app.post(base + "/import-url", authenticate, async (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      const input = z.object({
        url: publicUrl,
        sourceName: z.string().trim().min(1).max(120).default("Manual URL import"),
        sourceType: z.enum(["public_rfp", "agency_recruitment", "manual_url"]).default("manual_url"),
        confirmPermission: z.literal(true),
      }).strict().parse(req.body);
      const restricted = isPlatformManualOnly(input.url);
      if (restricted) return res.status(409).json({ error: restricted + " Do not use automated URL import for this platform." });
      const permission = await checkRobots(input.url);
      if (!permission.allowed) return res.status(403).json({ error: permission.reason });
      const { response, finalUrl } = await fetchWithRedirects(input.url, "GET", 9000);
      if (!response.ok) return res.status(422).json({ error: "Original listing returned HTTP " + response.status + "." });
      const type = response.headers.get("content-type") || "";
      if (!/(text\/html|application\/xhtml\+xml)/i.test(type)) return res.status(422).json({ error: "The URL did not return a public HTML listing page. Use manual field entry or RSS import." });
      const html = await response.text();
      if (!html.trim() || new TextEncoder().encode(html).length > 1_500_000) return res.status(422).json({ error: "The listing page is empty or exceeds the local import limit." });
      const title = cleanText(
        html.match(/<meta[^>]+(?:property|name)=["'](?:og:title|twitter:title)["'][^>]+content=["']([^"']+)["']/i)?.[1]
        || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
        || ""
      ).slice(0, 240);
      const description = cleanText(
        html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description|twitter:description)["'][^>]+content=["']([^"']+)["']/i)?.[1]
        || html.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1]
        || ""
      ).slice(0, 10000);
      const postedRaw = html.match(/<meta[^>]+(?:property|name)=["'](?:article:published_time|datePublished|date)["'][^>]+content=["']([^"']+)["']/i)?.[1]
        || html.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1]
        || "";
      const postedAt = migrateDate(postedRaw);
      const text = title + " " + description;
      const service = recommendService(text);
      if (!title || !service.serviceId) return res.status(422).json({ error: "No clear WordPress, website or related service request was detected. Enter the verified listing details manually instead." });
      const location = inferDiscoveryMarket(text);
      const budget = parseExplicitBudget(text);
      const deadlineRaw = text.match(/\b(?:deadline|closing date|closes)\s*[:\-]?\s*([A-Z0-9 ,\/\-]{6,40})/i)?.[1] || "";
      const deadline = migrateDate(deadlineRaw);
      const owner = uuid.parse(req.user.id);
      db = open(owner);
      const value = manualOpportunitySchema.parse({
        title, buyer: null, description, url: canonicalOpportunityUrl(finalUrl),
        sourceName: input.sourceName, sourceType: input.sourceType, sourceUrl: canonicalOpportunityUrl(finalUrl),
        postedAt, deadline, locationText: null, country: location.country, isRemote: location.remote,
        budgetMin: budget.min, budgetMax: budget.max, budgetCurrency: budget.currency,
        competitionCount: null, competitionLevel: "unknown", applicationFeeStatus: "unknown",
        applicationUrl: null, applicationMethod: null, serviceId: service.serviceId,
        eligibilityStatus: "review_required",
        eligibilityNotes: "Imported from the public page after operator-confirmed permission and robots.txt check. Buyer, competition and application cost remain unverified.",
        portfolioMatchType: "none", notes: "Only visible page title, description, explicit metadata date and explicit budget were extracted. Review the original source before using this record.",
      });
      const result = upsertOpportunity(db, value, null);
      return res.json({ ...result, opportunity: rowObject(db.prepare("SELECT * FROM opportunities WHERE id=?").get(result.id)), robots: permission.reason });
    } catch (error) {
      return res.status(400).json({ error: error instanceof z.ZodError ? "Confirm permission and supply a valid public listing URL." : error instanceof Error ? error.message : "Public URL import failed." });
    } finally { db?.close(); }
  });

  app.post(base + "/import-email", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      const owner = uuid.parse(req.user.id);
      const raw = z.string().trim().min(20).max(500000).parse(req.body?.rawEmail);
      const subject = raw.match(/^Subject:\s*(.+)$/im)?.[1]?.trim() || "Job alert email (review required)";
      const links = [...new Set([...raw.matchAll(/https?:\/\/[^\s<>"']+/gi)].map((m) => m[0].replace(/[),.;]+$/, "")))].slice(0, 20);
      if (!links.length) return res.status(400).json({ error: "No public listing URLs found in the alert. Use manual entry instead." });
      const description = readBodyText(raw) || raw.replace(/\s+/g, " ").slice(0, 10000);
      db = open(owner);
      let inserted = 0, duplicates = 0, rejected = 0;
      for (const link of links) {
        const platformRestriction = isPlatformManualOnly(link);
        try {
          const title = subject + (links.length > 1 ? " — listing link " + (inserted + duplicates + rejected + 1) : "");
          const input = manualOpportunitySchema.parse({
            title, buyer: null, description, url: link, sourceName: "Imported job alert email",
            sourceType: "job_alert_email", sourceUrl: null, postedAt: null, deadline: null,
            locationText: null, country: null, isRemote: false, budgetMin: null, budgetMax: null,
            budgetCurrency: null, competitionCount: null, competitionLevel: "unknown", applicationFeeStatus: "unknown",
            applicationUrl: null, applicationMethod: null, serviceId: recommendService(subject + " " + description).serviceId,
            eligibilityStatus: "review_required",
            eligibilityNotes: platformRestriction || "Email alert imported manually. Verify the original listing, posting date, buyer, budget and response permissions.",
            portfolioMatchType: "none", notes: "Imported from a job alert email. Email sent date is not treated as the job posting date.",
          });
          const result = upsertOpportunity(db, input, null);
          if (result.inserted) inserted++; else duplicates++;
        } catch { rejected++; }
      }
      return res.json({ inserted, duplicates, rejected, totalLinks: links.length, opportunities: listOpportunities(db) });
    } catch {
      return res.status(400).json({ error: "Could not parse this email alert. Paste a raw .eml message or import a CSV with title and url columns." });
    } finally { db?.close(); }
  });

  app.post(base + "/sources", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      db = open(uuid.parse(req.user.id));
      const input = sourceSchema.parse(req.body);
      addSource(db, input);
      return res.json({ sources: sourceRows(db) });
    } catch (error) {
      return res.status(400).json({ error: error instanceof z.ZodError ? "Enter a permitted public RSS/Atom URL and confirm publisher permission." : error instanceof Error ? error.message : "Source setup failed." });
    } finally { db?.close(); }
  });

  app.patch(base + "/sources/:id", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      db = open(uuid.parse(req.user.id));
      const id = z.string().min(1).max(80).parse(req.params.id);
      const source = db.prepare("SELECT * FROM sources WHERE id=?").get(id) as any;
      if (!source || source.access_mode !== "rss" || !source.url) return res.status(404).json({ error: "Only configured RSS sources can be changed here." });
      const enabled = z.object({ enabled: z.boolean() }).strict().parse(req.body).enabled;
      db.prepare("UPDATE sources SET enabled=?,updated_at=? WHERE id=?").run(enabled ? 1 : 0, todayIso(), id);
      return res.json({ sources: sourceRows(db) });
    } catch { return res.status(400).json({ error: "Source setting could not be saved." }); }
    finally { db?.close(); }
  });

  app.patch(base + "/opportunities/:id", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      db = open(uuid.parse(req.user.id));
      const patch = editSchema.parse(req.body);
      const updated = updateOpportunity(db, uuid.parse(req.params.id), patch);
      return res.json({ opportunity: updated, stats: storeStats(listOpportunities(db)), analytics: analytics(db) });
    } catch (error) {
      return res.status(400).json({ error: error instanceof z.ZodError ? "Invalid opportunity update. Review the field values." : error instanceof Error ? error.message : "Opportunity could not be updated." });
    } finally { db?.close(); }
  });

  app.post(base + "/opportunities/:id/proposal", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      db = open(uuid.parse(req.user.id));
      const id = uuid.parse(req.params.id);
      const row = db.prepare("SELECT * FROM opportunities WHERE id=?").get(id) as any;
      if (!row) return res.status(404).json({ error: "Opportunity not found." });
      const proposal = buildPersonalizedProposal({
        title: row.title, buyer: row.buyer, description: row.description, serviceId: row.service_id,
        recommendedPriceMin: row.recommended_price_min, recommendedPriceMax: row.recommended_price_max,
        budgetMin: row.budget_min, budgetMax: row.budget_max, budgetCurrency: row.budget_currency,
      });
      db.prepare("UPDATE opportunities SET proposal_draft=?,proposal_edited=?,status='proposal_ready',updated_at=? WHERE id=?")
        .run(proposal, proposal, todayIso(), id);
      return res.json({ proposal, opportunity: rowObject(db.prepare("SELECT * FROM opportunities WHERE id=?").get(id)) });
    } catch {
      return res.status(400).json({ error: "Proposal draft could not be created. No email or application was sent." });
    } finally { db?.close(); }
  });

  app.post(base + "/schedule", authenticate, (req: any, res) => {
    let db: LocalDb | null = null;
    try {
      db = open(uuid.parse(req.user.id));
      const input = scheduleSchema.parse(req.body);
      const prior = getSetting(db, "schedule", { lastRunAt: null });
      const next = { enabled: input.enabled, intervalHours: input.intervalHours, lastRunAt: prior.lastRunAt || null, nextRunAt: input.enabled ? (prior.lastRunAt ? new Date(Date.parse(prior.lastRunAt) + input.intervalHours * 3600000).toISOString() : todayIso()) : null };
      setSetting(db, "schedule", next);
      return res.json({ schedule: next, message: next.enabled ? "Schedule saved locally. It runs only while this local app is open." : "Local scheduled discovery disabled." });
    } catch { return res.status(400).json({ error: "Schedule setting could not be saved." }); }
    finally { db?.close(); }
  });

  async function schedulerTick() {
    let files: string[] = [];
    try { files = readdirSync(dir).filter((name) => /^project-discovery-[0-9a-f-]{36}\.sqlite$/.test(name)); } catch { return; }
    for (const file of files) {
      const owner = file.slice("project-discovery-".length, -".sqlite".length);
      if (activeRuns.has(owner)) continue;
      let due = false;
      let db: LocalDb | null = null;
      try {
        db = open(owner);
        const schedule = getSetting(db, "schedule", { enabled: false, intervalHours: 6, lastRunAt: null, nextRunAt: null });
        due = Boolean(schedule.enabled && (!schedule.nextRunAt || Date.parse(schedule.nextRunAt) <= Date.now()));
        if (due) {
          const nextRunAt = new Date(Date.now() + schedule.intervalHours * 3600000).toISOString();
          setSetting(db, "schedule", { ...schedule, lastRunAt: todayIso(), nextRunAt });
        }
      } catch { due = false; }
      finally { db?.close(); }
      if (!due) continue;
      activeRuns.add(owner);
      try { await runDiscovery(dir, owner, true); } catch { /* Status is visible on next local refresh. */ }
      finally { activeRuns.delete(owner); }
    }
  }

  function start() {
    if (scheduler) return;
    scheduler = setInterval(() => { void schedulerTick(); }, 60_000);
    scheduler.unref?.();
    void schedulerTick();
  }
  function close() {
    if (scheduler) clearInterval(scheduler);
    scheduler = null;
  }

  return { start, close };
}
