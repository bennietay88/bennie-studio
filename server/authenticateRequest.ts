type AuthClient = { auth: { getUser(token: string): PromiseLike<{ data: { user: any }; error: any }> } };
type FactorLookup = (token: string) => PromiseLike<{ data: { totp: Array<{ status?: string }> } | null; error: any }>;

/**
 * Verifies the access token with Supabase first. For accounts with a verified
 * TOTP factor, every authenticated API request additionally requires an AAL2
 * token. Factor lookup failures fail closed rather than silently downgrading.
 */
export function createAuthenticateRequest(supabase: AuthClient, listFactors?: FactorLookup) {
  return async (req: any, res: any, next: any) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader)
        return res.status(401).json({ error: "Missing Authorization header" });

      const match = typeof authHeader === "string" ? /^Bearer ([^\s,]+)$/i.exec(authHeader) : null;
      const token = match?.[1];
      if (!token || token === "undefined" || token.length > 8192) {
        return res.status(401).json({ error: "Unauthorized: Invalid token" });
      }

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(token);

      if (error || !user) {
        return res.status(401).json({ error: "Unauthorized: Invalid or expired token" });
      }

      if (listFactors) {
        const claims = (() => {
          try {
            const parts = token.split(".");
            if (parts.length !== 3) return null;
            return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
          } catch { return null; }
        })();
        if (!claims || claims.sub !== user.id) {
          return res.status(401).json({ error: "Unauthorized: Invalid token claims" });
        }
        // Supabase has already verified this JWT; AAL2 proves the factor challenge
        // succeeded, so avoid an extra Auth API factor lookup on elevated sessions.
        if (claims.aal === "aal2") {
          req.user = user;
          return next();
        }
        let factorResult: Awaited<ReturnType<FactorLookup>>;
        try { factorResult = await listFactors(token); } catch { return res.status(503).json({ error: "Account security verification is temporarily unavailable." }); }
        const { data: factors, error: factorError } = factorResult;
        if (factorError || !factors || !Array.isArray(factors.totp)) {
          return res.status(503).json({ error: "Account security verification is temporarily unavailable." });
        }
        const enrolled = factors.totp.some((factor) => factor.status === "verified");
        if (enrolled && claims.aal !== "aal2") {
          return res.status(403).json({ error: "MFA_REQUIRED", code: "MFA_REQUIRED" });
        }
      }

      req.user = user;
      next();
    } catch (err) {
      console.error("Auth middleware error");
      res
        .status(500)
        .json({ error: "Internal Server Error during authentication" });
    }
  };
}
