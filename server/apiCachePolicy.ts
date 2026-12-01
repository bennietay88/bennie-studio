/** API responses are private by default; public handlers must opt into caching explicitly. */
export function defaultApiCachePolicy(_req: unknown, res: any, next: () => void) {
  if (!res.hasHeader("Cache-Control")) {
    res.setHeader("Cache-Control", "private, no-store");
  }
  next();
}
