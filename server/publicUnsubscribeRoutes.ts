import type { Express } from "express";
import type { z } from "zod";

type Dependencies = {
  app: Express;
  UUID_SCHEMA: z.ZodTypeAny;
  supabaseAdmin: any;
  exactEmailPattern: (email: string) => string;
  suppressSalesRecipient: (...args: any[]) => Promise<any>;
};

export function registerPublicUnsubscribeRoutes({ app, UUID_SCHEMA, supabaseAdmin, exactEmailPattern, suppressSalesRecipient }: Dependencies) {
  // Email security scanners prefetch GET links. GET must never unsubscribe.
  app.get("/api/public/unsubscribe/:token", async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).send("Invalid unsubscribe link");
    res.setHeader("Cache-Control", "no-store");
    return res.type("html").send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe</title><body style="font-family:system-ui;background:#f8fafc;color:#0f172a;padding:48px"><main style="max-width:520px;margin:auto;background:white;padding:36px;border-radius:20px"><h1>Stop Bennie Studio sales emails?</h1><p>Confirm below to opt out of future sales outreach.</p><form method="post" action="/api/public/unsubscribe/${req.params.token}"><button style="cursor:pointer;padding:12px 20px;background:#0f172a;color:white;border:0;border-radius:10px">Unsubscribe</button></form></main></body></html>`);
  });
  app.post("/api/public/unsubscribe/:token", async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).send("Invalid unsubscribe link");
    try {
      const { data: message, error } = await supabaseAdmin.from("sales_messages").select("recipient").eq("unsubscribe_token", req.params.token).maybeSingle();
      if (error) throw error;
      if (message?.recipient) {
        await suppressSalesRecipient(supabaseAdmin, message.recipient, "opt_out", "email_unsubscribe", new Date().toISOString());
        const { error: revokeError } = await supabaseAdmin.from("leads")
          .update({ marketing_consent: false })
          .ilike("email", exactEmailPattern(message.recipient)).eq("marketing_consent", true);
        if (revokeError) throw revokeError;
      }
      res.setHeader("Cache-Control", "no-store");
      return res.type("html").send("<!doctype html><html><body style='font-family:system-ui;padding:60px'><main style='max-width:560px;margin:auto'><h1>You have been unsubscribed.</h1><p>Bennie Studio will not send further sales follow-ups to this address.</p></main></body></html>");
    } catch {
      return res.status(503).type("text").send("We could not save your request. Please retry.");
    }
  });
}
