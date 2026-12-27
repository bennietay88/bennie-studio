type AuthClient = { auth: { getUser(token: string): PromiseLike<{ data: { user: any }; error: any }> } };

/**
 * Supabase verifies the JWT and returns the user's enrolled MFA factors with
 * getUser(). Accounts with a verified factor require an AAL2 token on every
 * authenticated API request; accounts without one retain normal access.
 */
export function createAuthenticateRequest(supabase: AuthClient) {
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

      const factors = user.factors ?? [];
      if (!Array.isArray(factors)) {
        return res.status(503).json({ error: "Account security verification is temporarily unavailable." });
      }
      const enrolled = factors.some((factor: any) => factor?.status === "verified");

      // Unenrolled accounts need no additional assurance claim inspection: Supabase
      // has already validated their access token with getUser(token).
      if (enrolled) {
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

        // Supabase has verified this JWT; unknown assurance claims are never trusted.
        const assuranceLevel = claims.aal ?? "aal1";
        if (assuranceLevel !== "aal1" && assuranceLevel !== "aal2") {
          return res.status(401).json({ error: "Unauthorized: Invalid assurance level" });
        }
        if (assuranceLevel !== "aal2") {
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
