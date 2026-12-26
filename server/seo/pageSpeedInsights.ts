export type PageSpeedSnapshot = {
  status: "complete" | "unavailable";
  strategy: "mobile" | "desktop";
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
  speedIndexMs: number | null;
  firstContentfulPaintMs: number | null;
  serverResponseTimeMs: number | null;
  opportunities: Array<{ id: string; title: string; displayValue: string; savingsMs: number | null }>;
  errorCode?: string;
};

const score = (value: unknown) => typeof value === "number" ? Math.round(value * 100) : null;
const metric = (audits: Record<string, any>, id: string) => {
  const value = audits?.[id]?.numericValue;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

export async function fetchPageSpeedInsights(urlValue: string, options: { strategy?: "mobile" | "desktop"; apiKey?: string; timeoutMs?: number } = {}): Promise<PageSpeedSnapshot> {
  const strategy = options.strategy || "mobile";
  const empty = (errorCode: string): PageSpeedSnapshot => ({
    status: "unavailable", strategy, performanceScore: null, seoScore: null, accessibilityScore: null,
    bestPracticesScore: null, lcpMs: null, cls: null, tbtMs: null, speedIndexMs: null,
    firstContentfulPaintMs: null, serverResponseTimeMs: null, opportunities: [], errorCode,
  });
  let target: URL;
  try {
    target = new URL(urlValue);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) return empty("INVALID_URL");
  } catch { return empty("INVALID_URL"); }

  const params = new URLSearchParams({ url: target.toString(), strategy, locale: "en" });
  for (const category of ["performance", "seo", "accessibility", "best-practices"]) params.append("category", category);
  if (options.apiKey) params.set("key", options.apiKey);
  try {
    const response = await fetch("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?" + params.toString(), {
      signal: AbortSignal.timeout(options.timeoutMs || 15_000),
    });
    if (!response.ok) return empty("HTTP_" + response.status);
    const payload = await response.json() as any;
    const lighthouse = payload?.lighthouseResult;
    if (!lighthouse?.categories || !lighthouse?.audits) return empty("INVALID_RESPONSE");
    const audits = lighthouse.audits as Record<string, any>;
    const opportunities = Object.values(audits)
      .filter((item: any) => item?.details?.type === "opportunity" && typeof item?.score === "number" && item.score < 0.9)
      .map((item: any) => ({
        id: String(item.id || "opportunity"),
        title: String(item.title || "Performance opportunity").slice(0, 180),
        displayValue: String(item.displayValue || "").slice(0, 120),
        savingsMs: typeof item.details?.overallSavingsMs === "number" ? item.details.overallSavingsMs : null,
      }))
      .sort((a, b) => (b.savingsMs || 0) - (a.savingsMs || 0))
      .slice(0, 5);
    return {
      status: "complete",
      strategy,
      performanceScore: score(lighthouse.categories.performance?.score),
      seoScore: score(lighthouse.categories.seo?.score),
      accessibilityScore: score(lighthouse.categories.accessibility?.score),
      bestPracticesScore: score(lighthouse.categories["best-practices"]?.score),
      lcpMs: metric(audits, "largest-contentful-paint"),
      cls: metric(audits, "cumulative-layout-shift"),
      tbtMs: metric(audits, "total-blocking-time"),
      speedIndexMs: metric(audits, "speed-index"),
      firstContentfulPaintMs: metric(audits, "first-contentful-paint"),
      serverResponseTimeMs: metric(audits, "server-response-time"),
      opportunities,
    };
  } catch (error: any) {
    return empty(error?.name === "TimeoutError" || error?.name === "AbortError" ? "TIMEOUT" : "REQUEST_FAILED");
  }
}

export function buildPageSpeedFindings(snapshot: PageSpeedSnapshot) {
  if (snapshot.status !== "complete") return [];
  const findings: Array<{ issueKey: string; severity: "high" | "medium"; title: string; whatWeFound: string; recommendedAction: string; evidence: Record<string, unknown> }> = [];
  if (snapshot.performanceScore !== null && snapshot.performanceScore < 90) {
    findings.push({
      issueKey: "pagespeed:mobile-performance",
      severity: snapshot.performanceScore < 50 ? "high" : "medium",
      title: "Mobile Lighthouse performance score is below target",
      whatWeFound: "The mobile Lighthouse performance score is " + snapshot.performanceScore + "/100.",
      recommendedAction: "Review the largest contentful paint, blocking time and PageSpeed opportunities. Prioritize image optimization, render-blocking resources and heavy scripts.",
      evidence: { performanceScore: snapshot.performanceScore, strategy: snapshot.strategy },
    });
  }
  if (snapshot.lcpMs !== null && snapshot.lcpMs > 2500) {
    findings.push({
      issueKey: "pagespeed:largest-contentful-paint",
      severity: snapshot.lcpMs > 4000 ? "high" : "medium",
      title: "Largest contentful paint is slow",
      whatWeFound: "Mobile Lighthouse LCP is " + Math.round(snapshot.lcpMs) + " ms.",
      recommendedAction: "Optimize the largest above-the-fold image or content block, reduce server response time and avoid render-blocking resources.",
      evidence: { lcpMs: snapshot.lcpMs, strategy: snapshot.strategy },
    });
  }
  if (snapshot.cls !== null && snapshot.cls > 0.1) {
    findings.push({
      issueKey: "pagespeed:cumulative-layout-shift",
      severity: snapshot.cls > 0.25 ? "high" : "medium",
      title: "Cumulative layout shift is above target",
      whatWeFound: "Mobile Lighthouse CLS is " + snapshot.cls.toFixed(3) + ".",
      recommendedAction: "Reserve space for images, embeds and dynamic components; avoid inserting content above existing content after page load.",
      evidence: { cls: snapshot.cls, strategy: snapshot.strategy },
    });
  }
  if (snapshot.tbtMs !== null && snapshot.tbtMs > 200) {
    findings.push({
      issueKey: "pagespeed:total-blocking-time",
      severity: snapshot.tbtMs > 600 ? "high" : "medium",
      title: "Main-thread blocking time is high",
      whatWeFound: "Mobile Lighthouse total blocking time is " + Math.round(snapshot.tbtMs) + " ms.",
      recommendedAction: "Reduce JavaScript execution, split heavy bundles, defer non-critical scripts and remove unused code.",
      evidence: { tbtMs: snapshot.tbtMs, strategy: snapshot.strategy },
    });
  }
  for (const opportunity of snapshot.opportunities.slice(0, 3)) {
    findings.push({
      issueKey: "pagespeed:opportunity:" + opportunity.id,
      severity: opportunity.savingsMs && opportunity.savingsMs > 1000 ? "high" : "medium",
      title: opportunity.title,
      whatWeFound: opportunity.displayValue || "PageSpeed identified an optimization opportunity.",
      recommendedAction: "Review this Lighthouse opportunity and apply the recommended optimization where it does not harm the customer experience.",
      evidence: { opportunityId: opportunity.id, savingsMs: opportunity.savingsMs, strategy: snapshot.strategy },
    });
  }
  return findings;
}
