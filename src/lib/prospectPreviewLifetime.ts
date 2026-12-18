/** Unopened links expire after three days; viewed links have a seven-day hard limit. */
export const SALES_PREVIEW_TTL_MS = 7 * 86_400_000;
export const SALES_PREVIEW_UNVIEWED_TTL_MS = 3 * 86_400_000;
export function salesPreviewExpiresAt(raw: Record<string, any>): number {
  const issued = Date.parse(String(raw.previewShareIssuedAt || raw.previewPublishedAt || ""));
  const stated = raw.previewShareExpiresAt == null ? Number.POSITIVE_INFINITY : Date.parse(String(raw.previewShareExpiresAt));
  if (!Number.isFinite(issued) || Number.isNaN(stated) || raw.previewShareRevokedAt) return 0;
  const viewed = Date.parse(String(raw.previewShareViewedAt || ""));
  const lifetime = Number.isFinite(viewed) && viewed >= issued ? SALES_PREVIEW_TTL_MS : SALES_PREVIEW_UNVIEWED_TTL_MS;
  return Math.min(issued + lifetime, stated);
}
export const salesPreviewActive = (raw: Record<string, any>, now = Date.now()) =>
  Date.parse(String(raw.previewShareIssuedAt || raw.previewPublishedAt || "")) <= now && salesPreviewExpiresAt(raw) > now;
