import { isIP } from "node:net";

function ipv4IsNonPublic(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return true;
  const [a, b, c] = octets;
  return a === 0
    || a === 10
    || (a === 100 && b >= 64 && b <= 127)
    || a === 127
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0 && c === 0)
    || (a === 192 && b === 88 && c === 99)
    || (a === 198 && (b === 18 || b === 19))
    || (a === 198 && b === 51 && c === 100)
    || (a === 203 && b === 0 && c === 113)
    || a >= 224;
}

/** True for non-routable or special-purpose addresses that must not be fetched server-side. */
export function isNonPublicAddress(address: string): boolean {
  let normalized = String(address || "").replace(/^::ffff:/i, "").toLowerCase();
  const family = isIP(normalized);
  if (family === 4) return ipv4IsNonPublic(normalized);
  if (family !== 6) return true;
  try {
    normalized = new URL(`http://[${normalized}]/`).hostname.slice(1, -1).toLowerCase();
  } catch {
    return true;
  }
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (/^fe[89ab]/.test(normalized) || normalized.startsWith("ff")) return true;
  // The globally routed IPv6 unicast allocation is 2000::/3. Exclude documentation,
  // transition tunnels and the 3fff:: documentation prefix from server-side fetches.
  if (!/^[23]/.test(normalized)
    || normalized.startsWith("2001:db8:")
    || normalized.startsWith("2001::")
    || normalized.startsWith("2001:2:")
    || normalized.startsWith("2001:10:")
    || normalized.startsWith("2001:20:")
    || normalized.startsWith("2002:")
    || normalized.startsWith("3fff:")) return true;
  return false;
}
