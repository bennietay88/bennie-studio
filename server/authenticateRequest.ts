/** Auth client is injected to preserve the existing deployment and test boundary. */
export function createAuthenticateRequest(supabase: { auth: { getUser(token: string): PromiseLike<{ data: { user: any }; error: any }> } }) {
  return async (req: any, res: any, next: any) => {
    try {
      console.log(`[Auth] Authenticating request: ${req.method} ${req.path}`);
      const authHeader = req.headers.authorization;
      if (!authHeader)
        return res.status(401).json({ error: "Missing Authorization header" });

      const token = authHeader.split(" ")[1];
      if (!token || token === "undefined") {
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
      console.error("Auth middleware error:", err);
      res
        .status(500)
        .json({ error: "Internal Server Error during authentication" });
    }
  };
}
