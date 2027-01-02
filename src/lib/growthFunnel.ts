export type GrowthFunnelCounts = {
  prospects: number | null;
  previews: number | null;
  enquiries: number | null;
  proposals: number | null;
  businessRecords: number | null;
};

export const EMPTY_GROWTH_FUNNEL_COUNTS: GrowthFunnelCounts = {
  prospects: null,
  previews: null,
  enquiries: null,
  proposals: null,
  businessRecords: null,
};

type CountQueryResult = { count: number | null; error?: unknown | null };

/**
 * Preserve unavailable database counts as null. Never convert a failed query
 * or a missing exact count into a misleading zero.
 */
export function normalizeGrowthFunnelCounts(results: readonly CountQueryResult[]): GrowthFunnelCounts {
  if (
    results.length !== 5 ||
    results.some((result) =>
      result.error != null ||
      typeof result.count !== "number" ||
      !Number.isFinite(result.count) ||
      result.count < 0
    )
  ) {
    return EMPTY_GROWTH_FUNNEL_COUNTS;
  }

  return {
    prospects: results[0].count,
    previews: results[1].count,
    enquiries: results[2].count,
    proposals: results[3].count,
    businessRecords: results[4].count,
  };
}

export function formatGrowthFunnelCount(value: number | null, loading: boolean): string {
  if (loading) return "…";
  if (value === null) return "Data unavailable";
  return value.toLocaleString("en-MY");
}
