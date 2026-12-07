/** Seven days from issuance; legacy links cannot exceed seven days from publication. */
export const SALES_PREVIEW_TTL_MS = 7 * 86_400_000;
export function salesPreviewExpiresAt(raw: Record<string, any>): number {
  const issued = Date.parse(String(raw.previewShareIssuedAt || raw.previewPublishedAt || ""));
  const stated = raw.previewShareExpiresAt == null ? Number.POSITIVE_INFINITY : Date.parse(String(raw.previewShareExpiresAt));
  if (!Number.isFinite(issued) || Number.isNaN(stated) || raw.previewShareRevokedAt) return 0;
  return Math.min(issued + SALES_PREVIEW_TTL_MS, stated);
}
export const salesPreviewActive = (raw: Record<string, any>, now = Date.now()) =>
  Date.parse(String(raw.previewShareIssuedAt || raw.previewPublishedAt || "")) <= now && salesPreviewExpiresAt(raw) > now;
