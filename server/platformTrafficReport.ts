import { summarizePlatformTraffic } from "../src/lib/trafficAnalytics.js";

type TrafficRows = { pageViews: any[]; trackingEvents: any[]; profiles: any[]; businesses: any[]; leads: any[] };
export function buildPlatformTrafficReport({ pageViews, trackingEvents, profiles, businesses, leads }: TrafficRows, days: number, now = new Date()) {
  const clickEventPattern = /(click|cta|whatsapp|call|email|booking|quote|checkout|form_submit|appointment)/i;
  const clickEvents = trackingEvents.filter((event) =>
    clickEventPattern.test(String(event.event_type || "")),
  );
  const actualPageViews = pageViews.filter((view) => !String(view.page_path || "").includes(":"));
  const aggregate = summarizePlatformTraffic({ pageViews: actualPageViews, trackingEvents, profiles, businesses, leads });

  const topPages = Object.entries(
    actualPageViews.reduce((acc: Record<string, number>, view) => {
      const path = String(view.page_path || "/");
      acc[path] = (acc[path] || 0) + 1;
      return acc;
    }, Object.create(null)),
  )
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => Number(b.count) - Number(a.count));

  const utcToday = now;
  const utcMidnight = Date.UTC(utcToday.getUTCFullYear(), utcToday.getUTCMonth(), utcToday.getUTCDate());
  const dateKeys = Array.from({ length: days }, (_, index) =>
    new Date(utcMidnight - (days - 1 - index) * 86400000).toISOString().slice(0, 10),
  );
  // Aggregate each source once rather than filtering every row for every date.
  const buckets = new Map(dateKeys.map(date => [date, { date, views: 0, visitors: new Set<string>(), clicks: 0, registrations: 0 }]));
  for (const view of actualPageViews) {
    const bucket = buckets.get(String(view.created_at || "").slice(0, 10));
    if (bucket) { bucket.views++; if (view.visitor_id) bucket.visitors.add(view.visitor_id); }
  }
  for (const event of clickEvents) {
    const bucket = buckets.get(String(event.created_at || "").slice(0, 10));
    if (bucket) bucket.clicks++;
  }
  for (const profile of profiles) {
    const bucket = buckets.get(String(profile.created_at || "").slice(0, 10));
    if (bucket) bucket.registrations++;
  }
  const trend = [...buckets.values()].map(({ date, views, visitors, clicks, registrations }) => ({
    date, views, uniques: visitors.size, clicks, registrations,
  }));

  const normalizeSource = (referrer?: string | null) => {
    if (!referrer) return "Direct / unknown";
    try {
      const host = new URL(referrer).hostname.replace(/^www\./, "");
      return host || "Direct / unknown";
    } catch {
      return String(referrer).slice(0, 60) || "Direct / unknown";
    }
  };
  const sources = Object.entries(
    actualPageViews.reduce((acc: Record<string, number>, view) => {
      const source = normalizeSource(view.referrer);
      acc[source] = (acc[source] || 0) + 1;
      return acc;
    }, Object.create(null)),
  )
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => Number(b.count) - Number(a.count))
    .slice(0, 8);

  const recentEvents = trackingEvents.slice(0, 12).map((event) => ({
    eventType: event.event_type || "event",
    sourcePage: event.source_page || event.metadata?.pagePath || "/",
    label: event.metadata?.label || event.metadata?.buttonLabel || event.event_type || "Event",
    createdAt: event.created_at,
  }));

  return {
    success: true,
    aggregate,
    topPages,
    trend,
    sources,
    recentEvents,
  };
}
