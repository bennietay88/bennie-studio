import type { Website } from "../types.js";
import type { DesignQualityMetrics, DesignQaCheck } from "./designQa.js";

export type DesignCandidateMode = "fast" | "premium" | "brand_led";
export type DesignCandidateQuality = {
  score: number;
  productionReady: boolean;
  checks: DesignQaCheck[];
  metrics: DesignQualityMetrics;
};
export type DesignCandidate<T = unknown> = {
  compositionSeed: number;
  website: Website;
  quality: DesignCandidateQuality;
  [key: string]: unknown;
};

export function resolveDesignCandidateSeeds(mode: DesignCandidateMode): number[] {
  return mode === "fast" ? [0] : [0, 1, 2, 3];
}

/** A content/colour-independent fingerprint for structural design comparison. */
export function getDesignCandidateFingerprint(website: Website): string {
  return (website.pages || []).flatMap((page, pageIndex) => {
    // Page names and copy are authored content; use route identity or position only.
    const pageKey = String(page.slug || (pageIndex === 0 ? "home" : `page-${pageIndex}`));
    const sections = (page.sections || [])
      .filter((section) => section.isVisible !== false)
      .map((section) => {
        const variant = String(section.settings?.variant || "default");
        const alignment = String(section.settings?.textAlign || "auto");
        return `${pageKey}:${String(section.type || "unknown")}:${variant}:${alignment}`;
      });
    return [`page:${pageKey}`, ...sections];
  }).join("|");
}

function sequenceSimilarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  let previous = new Array<number>(b.length + 1).fill(0);
  for (const token of a) {
    const current = [0];
    for (let index = 0; index < b.length; index += 1) {
      current.push(token === b[index]
        ? previous[index] + 1
        : Math.max(previous[index + 1], current[index]));
    }
    previous = current;
  }
  return (2 * previous[b.length]) / (a.length + b.length);
}

function noveltyAgainst(fingerprint: string, others: string[]): number {
  if (!others.length) return 100;
  const sequence = fingerprint.split("|").filter(Boolean);
  const distances = others.map((other) =>
    1 - sequenceSimilarity(sequence, other.split("|").filter(Boolean))
  );
  return Math.round((distances.reduce((sum, value) => sum + value, 0) / distances.length) * 100);
}

function fitness(quality: DesignCandidateQuality): number {
  const metrics = quality.metrics;
  const highFailures = quality.checks.filter((check) => check.severity === "high" && !check.pass).length;
  return (
    quality.score * 0.32 +
    metrics.visualVariety * 0.18 +
    metrics.hierarchy * 0.15 +
    metrics.conversionClarity * 0.18 +
    metrics.proofQuality * 0.07 +
    metrics.identityPreservation * 0.05 +
    (100 - metrics.aiTemplateRisk) * 0.05 -
    highFailures * 4 -
    (quality.productionReady ? 0 : 6)
  );
}

/**
 * Rank for quality first, structural novelty second. Novelty is a tie-breaker
 * rather than permission to select a weaker or unsafe website.
 */
export function rankDesignCandidates<T extends DesignCandidate>(
  candidates: T[],
): Array<T & { fingerprint: string; novelty: number; rank: number; uniqueCompositions: number }> {
  if (!candidates.length) throw new Error("At least one design candidate is required.");
  const fingerprints = candidates.map((candidate) => getDesignCandidateFingerprint(candidate.website));
  const uniqueCompositions = new Set(fingerprints).size;
  return candidates.map((candidate, index) => {
    const novelty = noveltyAgainst(
      fingerprints[index],
      fingerprints.filter((_, otherIndex) => otherIndex !== index),
    );
    const rank = fitness(candidate.quality) * 0.9 + novelty * 0.1;
    return { ...candidate, fingerprint: fingerprints[index], novelty, rank, uniqueCompositions };
  }).sort((a, b) =>
    Number(b.quality.productionReady) - Number(a.quality.productionReady)
    || b.rank - a.rank
    || b.quality.score - a.quality.score
    || a.compositionSeed - b.compositionSeed
  );
}
