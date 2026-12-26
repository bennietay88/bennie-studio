import { createHmac, timingSafeEqual } from "node:crypto";

type E2EUser = { id: string; email?: string; aud: string; role: string };

/**
 * Local browser-test verifier. It accepts only short-lived HS256 fixture JWTs
 * signed with the dedicated test secret. api/index.ts additionally requires
 * E2E_TEST=true, NODE_ENV=test and a non-Vercel process before using this client.
 */
export function createE2EAuthClient(secret: string) {
  if (!secret || secret.length < 32) throw new Error("E2E auth signing secret is not configured");

  return {
    auth: {
      async getUser(token: string): Promise<{ data: { user: E2EUser | null }; error: Error | null }> {
        try {
          const parts = token.split(".");
          if (parts.length !== 3) throw new Error("Malformed test token");
          const [encodedHeader, encodedPayload, encodedSignature] = parts;
          const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
          const claims = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
          if (header.alg !== "HS256" || header.typ !== "JWT") throw new Error("Unsupported test token");
          const expected = createHmac("sha256", secret).update(`${encodedHeader}.${encodedPayload}`).digest();
          const actual = Buffer.from(encodedSignature, "base64url");
          if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error("Invalid test token signature");
          const now = Math.floor(Date.now() / 1000);
          if (
            typeof claims.sub !== "string" ||
            claims.aud !== "authenticated" ||
            claims.role !== "authenticated" ||
            typeof claims.exp !== "number" ||
            claims.exp <= now ||
            typeof claims.iat !== "number" ||
            claims.iat > now + 30 ||
            claims.exp - claims.iat > 3600
          ) throw new Error("Invalid or expired test token claims");
          return {
            data: { user: { id: claims.sub, email: claims.email, aud: claims.aud, role: claims.role } },
            error: null,
          };
        } catch (error) {
          return { data: { user: null }, error: error instanceof Error ? error : new Error("Invalid test token") };
        }
      },
      async listFactors(_token: string) {
        return { data: { all: [], totp: [], phone: [] }, error: null };
      },
    },
  };
}
