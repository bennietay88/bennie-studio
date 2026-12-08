/** Shared URL policy for published portfolio content and CMS input. */
export function isActivePublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    return url.protocol === "https:" && !url.username && !url.password && !/^sitesprint\.bennietay\.com$/.test(host);
  } catch { return false; }
}
