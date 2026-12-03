// Only known singleton SEO fields are managed. Verification tokens, hreflang,
// stylesheets, scripts, and intentionally repeatable metadata are not deduplicated.
const singleNames = new Set([
  "description", "robots", "googlebot", "bingbot", "keywords", "referrer",
  "twitter:card", "twitter:title", "twitter:description", "twitter:image",
  "twitter:image:alt", "twitter:site", "twitter:creator",
]);
const singleProperties = new Set([
  "og:title", "og:description", "og:type", "og:url", "og:image",
  "og:image:alt", "og:site_name", "og:locale",
]);

export type HeadAttributes = Record<string, string>;
export type HeadRecord = { tag: "meta" | "link"; attrs: HeadAttributes };

export function seoKey(tag: string, attrs: Record<string, unknown>): string | undefined {
  if (tag === "link" && String(attrs.rel || "").toLowerCase() === "canonical") return "canonical";
  if (tag !== "meta") return;
  const name = String(attrs.name || "").toLowerCase();
  const property = String(attrs.property || "").toLowerCase();
  if (singleNames.has(name) || singleProperties.has(name)) return name;
  if (singleProperties.has(property) || singleNames.has(property)) return property;
}

export function mergeRobots(values: string[]): string {
  const directives = new Set(values.flatMap(value => value.toLowerCase().split(",").map(x => x.trim()).filter(Boolean)));
  if (directives.delete("none")) { directives.add("noindex"); directives.add("nofollow"); }
  if (directives.delete("all")) { directives.add("index"); directives.add("follow"); }
  if (directives.has("noindex")) directives.delete("index");
  if (directives.has("nofollow")) directives.delete("follow");
  return [...directives].join(",");
}
