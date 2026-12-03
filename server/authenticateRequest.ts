/** Auth client is injected to preserve the existing deployment and test boundary. */
export function createAuthenticateRequest(supabase: { auth: { getUser(token: string): PromiseLike<{ data: { user: any }; error: any }> } }) {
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
        return res
          .status(401)
          .json({ error: "Unauthorized: Invalid or expired token" });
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
