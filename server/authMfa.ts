/**
 * Read the AAL2 claim only after the route's authenticate middleware has
 * verified this exact bearer token with Supabase. This helper is a gate, not
 * an authentication or token-signature verifier.
 */
export function hasAal2Session(req: { headers?: { authorization?: unknown }; user?: { id?: unknown } }): boolean {
  try {
    const token = String(req.headers?.authorization || "").trim().split(/\s+/)[1] || "";
    const parts = token.split(".");
    if (parts.length !== 3 || !req.user?.id) return false;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims?.aal === "aal2" && claims?.sub === req.user.id;
  } catch {
    return false;
  }
}
