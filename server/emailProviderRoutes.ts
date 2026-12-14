import { z } from "zod";
import { emailProviderStatus, selectEmailProvider, verifyHostingerSmtp } from "./emailProviders.js";
import { structuredLog } from "./observability.js";

type Dependencies = {
  app: any;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  refreshPlatformSettings: () => Promise<void>;
  getPlatformSettings: () => any;
  clearResendConfigCache: () => void;
  loadHostingerSettings: () => Promise<NodeJS.ProcessEnv>;
  uuidSchema: z.ZodTypeAny;
};

const denyDisabledAdmin = (res: any, error: any) =>
  ["ACCOUNT_DISABLED", "PROFILE_NOT_FOUND"].includes(String(error?.message))
    ? res.status(403).json({ error: "Super admin required" })
    : null;

export function registerEmailProviderRoutes({
  app,
  authenticate,
  supabaseAdmin,
  getProfileForUser,
  refreshPlatformSettings,
  getPlatformSettings,
  clearResendConfigCache,
  loadHostingerSettings,
  uuidSchema,
}: Dependencies) {
  app.get("/api/admin/email-providers/status", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      await refreshPlatformSettings();
      const { data, error } = await supabaseAdmin.from("hostinger_smtp_settings")
        .select("smtp_user,from_email,smtp_port,updated_at").eq("id", 1).maybeSingle();
      if (error) throw new Error("HOSTINGER_SETTINGS_UNAVAILABLE");
      const { data: resendAccounts, error: resendAccountsError } = await supabaseAdmin
        .from("resend_provider_accounts").select("id,name,from_address,updated_at").order("created_at", { ascending: true });
      if (resendAccountsError) throw new Error("RESEND_SETTINGS_UNAVAILABLE");
      const { data: resendAssignments, error: resendAssignmentsError } = await supabaseAdmin
        .from("resend_provider_assignments").select("purpose,account_id");
      if (resendAssignmentsError) throw new Error("RESEND_SETTINGS_UNAVAILABLE");
      const accountById = new Map((resendAccounts || []).map((account: any) => [account.id, account]));
      const assignmentMap = Object.fromEntries((resendAssignments || []).map((assignment: any) => [assignment.purpose, assignment.account_id]));
      const primaryResendAccount: any = assignmentMap.transactional ? accountById.get(assignmentMap.transactional) : null;
      const resendEnvironmentFrom = process.env.RESEND_FROM_EMAIL || getPlatformSettings()?.emailFrom || null;
      const resendEnvironmentConfigured = Boolean(process.env.RESEND_API_KEY && resendEnvironmentFrom);
      return res.json({
        providers: {
          ...emailProviderStatus(),
          resend: {
            configured: Boolean(resendAccounts?.length || resendEnvironmentConfigured),
            fallbackConfigured: resendEnvironmentConfigured,
            from: primaryResendAccount?.from_address || resendEnvironmentFrom,
            source: primaryResendAccount ? "portal" : "environment",
            updatedAt: primaryResendAccount?.updated_at || null,
            accounts: (resendAccounts || []).map((account: any) => ({
              id: account.id, name: account.name, from: account.from_address, updatedAt: account.updated_at,
            })),
            assignments: {
              transactional: assignmentMap.transactional || null,
              sales: assignmentMap.sales || null,
            },
          },
          hostinger: {
            configured: Boolean(data?.smtp_user),
            from: data?.from_email || null,
            smtpHost: "smtp.hostinger.com",
            smtpPort: data?.smtp_port || 465,
            updatedAt: data?.updated_at || null,
            quotaNote: "Respect the mailbox rolling 24-hour sending limit and Hostinger acceptable-use rules.",
          },
        },
        selection: {
          transactional: selectEmailProvider(getPlatformSettings()?.transactionalEmailProvider),
          sales: selectEmailProvider(getPlatformSettings()?.salesEmailProvider),
        },
      });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      return res.status(503).json({ error: "Email provider settings unavailable. Check database migration." });
    }
  });

  // A read-only receiving probe uses the same sales account as delivery.
  // Never send a message or return credentials or mailbox contents to the browser.
  app.post("/api/admin/email-providers/resend/check", authenticate, async (req: any, res) => {
    res.set("Cache-Control","private, no-store");
    try {
      const profile=await getProfileForUser(req.user.id);
      if(profile?.status!=="active"||profile?.role!=="super_admin")return res.status(403).json({error:"Super admin required"});
      const {data,error}=await supabaseAdmin.rpc("get_resend_provider_credentials_for_purpose",{p_purpose:"sales"});
      const key=Array.isArray(data)?data[0]?.api_key:null;
      if(error||typeof key!=="string"||!key.startsWith("re_"))return res.status(409).json({error:"No assigned Resend sales credential. Save your account first."});
      const response=await fetch("https://api.resend.com/emails/receiving?limit=1",{headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(8000),cache:"no-store"});
      if(response.status===401||response.status===403)return res.status(409).json({error:"Resend rejected the key or its receiving permissions. Use a valid full-access key."});
      if(!response.ok)return res.status(503).json({error:"Resend receiving API is unavailable. No message was sent."});
      const body=await response.json() as {data?:unknown};
      if(!Array.isArray(body.data))return res.status(503).json({error:"Unexpected receiving API response."});
      return res.json({ok:true,receivingAccess:true});
    }catch(error:any){
      const denied=denyDisabledAdmin(res,error);if(denied)return denied;
      return res.status(503).json({error:"Could not verify Resend access. No message was sent."});
    }
  });

  app.put("/api/admin/email-providers/resend/accounts", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      const parsed = z.object({
        accountId: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(80),
        fromAddress: z.string().trim().min(5).max(320),
        apiKey: z.string().regex(/^re_[A-Za-z0-9_-]{12,256}$/).optional(),
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid Resend account name, sender or API key format." });
      const { data, error } = await supabaseAdmin.rpc("save_resend_provider_account", {
        p_account_id: parsed.data.accountId || null,
        p_name: parsed.data.name,
        p_from_address: parsed.data.fromAddress,
        p_api_key: parsed.data.apiKey || null,
      });
      if (error) {
        structuredLog("warn", "resend_account_save_rejected", { code: error.code || "unknown" });
        return res.status(error.code === "22023" ? 400 : error.code === "23505" ? 409 : 503)
          .json({ error: error.code === "23505" ? "An account with that name already exists." : error.code === "22023" ? "Invalid Resend account name, sender or API key format." : "Could not securely store Resend settings." });
      }
      clearResendConfigCache();
      structuredLog("info", "resend_account_updated", { actorId: req.user.id, accountId: data?.id });
      return res.json({ success: true, account: { id: data.id, name: data.name, from: data.from } });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      return res.status(503).json({ error: "Could not securely store Resend settings." });
    }
  });

  app.put("/api/admin/email-providers/resend/assignments/:purpose", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      if (!["transactional", "sales"].includes(String(req.params.purpose))) return res.status(400).json({ error: "Invalid email purpose." });
      const parsed = z.object({ accountId: z.string().uuid().nullable() }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid Resend account assignment." });
      const { error } = await supabaseAdmin.rpc("assign_resend_provider_account", {
        p_purpose: req.params.purpose, p_account_id: parsed.data.accountId,
      });
      if (error) {
        structuredLog("warn", "resend_assignment_rejected", { code: error.code || "unknown", purpose: req.params.purpose });
        return res.status(error.code === "22023" ? 400 : 503).json({ error: "Could not update Resend account assignment." });
      }
      clearResendConfigCache();
      return res.json({ success: true });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      return res.status(503).json({ error: "Could not update Resend account assignment." });
    }
  });

  app.delete("/api/admin/email-providers/resend/accounts/:accountId", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      if (!uuidSchema.safeParse(req.params.accountId).success) return res.status(400).json({ error: "Invalid Resend account." });
      const { data, error } = await supabaseAdmin.rpc("delete_resend_provider_account", { p_account_id: req.params.accountId });
      if (error) {
        structuredLog("warn", "resend_account_delete_rejected", { code: error.code || "unknown" });
        return res.status(error.code === "23503" ? 409 : 503).json({
          error: error.code === "23503" ? "Reassign this account before removing it." : "Could not remove Resend account.",
        });
      }
      clearResendConfigCache();
      return res.json({ success: Boolean(data) });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      return res.status(503).json({ error: "Could not remove Resend account." });
    }
  });

  app.put("/api/admin/email-providers/resend", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      const parsed = z.object({
        fromAddress: z.string().trim().min(5).max(320),
        apiKey: z.string().regex(/^re_[A-Za-z0-9_-]{12,256}$/).optional(),
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid Resend sender or API key format." });
      const { data, error } = await supabaseAdmin.rpc("save_resend_provider_settings", {
        p_from_address: parsed.data.fromAddress,
        p_api_key: parsed.data.apiKey ?? null,
      });
      if (error) {
        structuredLog("warn", "resend_portal_save_rejected", { code: error.code || "unknown" });
        return res.status(error.code === "22023" ? 400 : 503)
          .json({ error: error.code === "22023" ? "Invalid Resend sender or API key format." : "Could not securely store Resend settings." });
      }
      clearResendConfigCache();
      structuredLog("info", "resend_portal_settings_updated", { actorId: req.user.id });
      return res.json({ success: true, configured: true, from: data?.from || parsed.data.fromAddress });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      return res.status(503).json({ error: "Could not securely store Resend settings." });
    }
  });

  app.put("/api/admin/email-providers/hostinger", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      const parsed = z.object({
        smtpUser: z.string().trim().email().max(254),
        fromEmail: z.string().trim().email().max(254),
        smtpPort: z.union([z.literal(465), z.literal(587)]),
        password: z.string().min(1).max(1024).optional(),
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid Hostinger mailbox settings." });
      const { smtpUser, fromEmail, smtpPort, password } = parsed.data;
      if (smtpUser.toLowerCase() !== fromEmail.toLowerCase()) {
        return res.status(400).json({ error: "The sender must match the authenticated Hostinger mailbox." });
      }
      const { data, error } = await supabaseAdmin.rpc("save_hostinger_smtp_settings", {
        p_smtp_user: smtpUser, p_from_email: fromEmail, p_smtp_port: smtpPort, p_password: password ?? null,
      });
      if (error) {
        structuredLog("warn", "hostinger_portal_save_rejected", { code: error.code || "unknown" });
        return res.status(error.code === "22023" ? 400 : 503)
          .json({ error: error.code === "22023" ? "Mailbox configuration or password is invalid." : "Could not securely store Hostinger settings." });
      }
      structuredLog("info", "hostinger_portal_settings_updated", { actorId: req.user.id });
      return res.json({ success: true, configured: true, from: data?.from || fromEmail, smtpPort });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      return res.status(503).json({ error: "Could not securely store Hostinger settings." });
    }
  });

  app.post("/api/admin/email-providers/hostinger/verify", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      await verifyHostingerSmtp(await loadHostingerSettings());
      return res.json({ connected: true, description: "Hostinger SMTP authentication and TLS verified. No email was sent." });
    } catch (error: any) {
      const denied = denyDisabledAdmin(res, error); if (denied) return denied;
      const authFailed = error?.message === "HOSTINGER_AUTH_ERROR";
      structuredLog("warn", "hostinger_smtp_connection_failed", { category: authFailed ? "auth" : "connection" });
      return res.status(503).json({ error: authFailed
        ? "Hostinger rejected the mailbox credentials. Check the username/password."
        : "Hostinger SMTP could not be verified. Check saved credentials and SMTP connectivity." });
    }
  });

}
