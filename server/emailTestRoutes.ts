type Dependencies = {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  getProfileForUser: (userId: string) => Promise<any>;
  EMAIL_SCHEMA: { safeParse: (value: unknown) => { success: boolean } };
  sendConfiguredEmail: (purpose: "transactional", message: { to: string; subject: string; html: string }) => Promise<{ data?: any; error?: any }>;
};

const TEST_EMAIL_SUBJECT = "Bennie Studio transactional email test";
const TEST_EMAIL_HTML = `
  <div style="font-family: sans-serif; padding: 20px; color: #333;">
    <h2 style="color: #4f46e5;">Transactional email is working</h2>
    <p>This test message confirms that Bennie Studio can send transactional email.</p>
  </div>
`;

export function registerEmailTestRoutes(deps: Dependencies) {
  const { app, authenticate, rateLimit, getProfileForUser, EMAIL_SCHEMA, sendConfiguredEmail } = deps;

  app.post(
    "/api/send-email/test",
    authenticate,
    rateLimit({
      windowMs: 10 * 60 * 1000,
      max: 3,
      keyPrefix: "email-test",
      key: (req: any) => req.user?.id || "anonymous",
    }),
    async (req: any, res: any) => {
      try {
        const profile = await getProfileForUser(req.user.id);
        if (profile?.status !== "active" || !["business_admin", "super_admin", "staff"].includes(profile.role)) {
          return res.status(403).json({ error: "EMAIL_TEST_FORBIDDEN" });
        }

        const recipient = req.user.email;
        if (!EMAIL_SCHEMA.safeParse(recipient).success) {
          return res.status(403).json({ error: "EMAIL_TEST_RECIPIENT_UNAVAILABLE" });
        }

        const { data, error } = await sendConfiguredEmail("transactional", {
          to: recipient,
          subject: TEST_EMAIL_SUBJECT,
          html: TEST_EMAIL_HTML,
        });
        if (error) {
          console.error("Transactional email test provider error:", error);
          return res.status(502).json({ error: "EMAIL_PROVIDER_ERROR", message: "Email could not be sent. Please try again." });
        }
        return res.json({ success: true, id: data?.id || null });
      } catch (error: any) {
        if (["ACCOUNT_DISABLED", "PROFILE_NOT_FOUND"].includes(String(error?.message))) {
          return res.status(403).json({ error: "EMAIL_TEST_FORBIDDEN" });
        }
        if (error?.message === "RESEND_CONFIG_ERROR") {
          return res.status(503).json({ error: "EMAIL_SERVICE_NOT_CONFIGURED", message: "Configure a transactional email provider before sending a test." });
        }
        console.error("Transactional email test failed:", error?.message || error);
        return res.status(500).json({ error: "EMAIL_TEST_FAILED", message: "Email could not be sent. Please try again." });
      }
    },
  );
}
