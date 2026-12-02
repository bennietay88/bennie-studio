import type { Request, Response } from "express";
import { buildPlatformTrafficReport, normalizeSqlTrafficReport } from "./platformTrafficReport.js";
import { structuredLog } from "./observability.js";

export function platformTrafficSqlEnabled(value = process.env.PLATFORM_TRAFFIC_SQL_AGGREGATION) {
  return value !== "false";
}

export function createPlatformTrafficHandler(supabaseAdmin: any, safeErrorMessage: (error: any) => string) {
  return async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "private, no-store");
    const started = Date.now();
    try {
      const days = Math.min(90, Math.max(1, parseInt(String(req.query.days || "")) || 30));
      const reportNow = new Date();
      const since = new Date(reportNow);
      since.setUTCDate(since.getUTCDate() - days);
      const sinceIso = since.toISOString();

      if (platformTrafficSqlEnabled()) {
        const { data, error } = await supabaseAdmin.rpc("get_platform_traffic_report", {
          p_since: sinceIso, p_until: reportNow.toISOString(), p_days: days,
        });
        if (!error) {
          const report = normalizeSqlTrafficReport(data);
          structuredLog("info", "platform_traffic_report", { mode: "sql", days, durationMs: Date.now() - started });
          return res.json(report);
        }
        if (!["PGRST202", "42883"].includes(String(error.code))) throw error;
        structuredLog("warn", "platform_traffic_rpc_missing", { days });
      }

      // Compatibility path for missing RPC or explicit rollback. Fail on source
      // errors instead of presenting an incomplete report as authoritative.
      const fetchAllRows = async (buildQuery: (from: number, to: number) => any) => {
        const rows: any[] = [];
        const pageSize = 1000;
        for (let from = 0; ; from += pageSize) {
          const { data, error } = await buildQuery(from, from + pageSize - 1);
          if (error) throw error;
          const page = data || [];
          rows.push(...page);
          if (page.length < pageSize) break;
        }
        return rows;
      };

      const [
        pageViewsResult,
        trackingEventsResult,
        profilesResult,
        businessesResult,
        leadsResult,
      ] = await Promise.all([
        fetchAllRows((from, to) => supabaseAdmin
          .from("page_views")
          .select("visitor_id, session_id, page_path, referrer, created_at")
          .gte("created_at", sinceIso)
          .lte("created_at", reportNow.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to)),
        fetchAllRows((from, to) => supabaseAdmin
          .from("tracking_events")
          .select("event_type, source_platform, source_page, metadata, created_at")
          .gte("created_at", sinceIso)
          .lte("created_at", reportNow.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to)),
        fetchAllRows((from, to) => supabaseAdmin
          .from("profiles")
          .select("id, created_at")
          .gte("created_at", sinceIso)
          .lte("created_at", reportNow.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to)),
        fetchAllRows((from, to) => supabaseAdmin
          .from("businesses")
          .select("id, created_at")
          .gte("created_at", sinceIso)
          .lte("created_at", reportNow.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to)),
        fetchAllRows((from, to) => supabaseAdmin
          .from("leads")
          .select("id, source, status, visitor_id, created_at")
          .gte("created_at", sinceIso)
          .lte("created_at", reportNow.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to)),
      ]);

      const [pageViews, trackingEvents, profiles, businesses, leads] = [pageViewsResult, trackingEventsResult, profilesResult, businessesResult, leadsResult];

      const report = buildPlatformTrafficReport({ pageViews, trackingEvents, profiles, businesses, leads }, days, reportNow);
      structuredLog("info", "platform_traffic_report", { mode: "legacy", days, durationMs: Date.now() - started });
      return res.json(report);
    } catch (error: any) {
      console.error("Traffic metrics error:", error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  };
}
