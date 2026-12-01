import { z } from "zod";

type Dependencies = {
  app: any;
  authenticate: any;
  uuidSchema: any;
  validateBody: (schema: any, req: any, res: any) => any;
  assertBusinessRoleAccess: (userId: string, businessId: string, options: any) => Promise<any>;
  supabaseAdmin: any;
  handleAccessError: (res: any, error: any) => any;
  publicAppUrl: () => string;
  canTransitionLifecycle: (current: string, next: string) => boolean;
  salesRecordId: (input: string) => string;
};

const ACCESS_ERRORS = ["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"];

export function registerCustomerApprovalRoutes(deps: Dependencies) {
  const { app, authenticate, validateBody, assertBusinessRoleAccess, supabaseAdmin, handleAccessError, publicAppUrl, canTransitionLifecycle, salesRecordId } = deps;
  const UUID_SCHEMA = deps.uuidSchema;

  app.post("/api/admin/businesses/:businessId/approval-request", authenticate, async (req: any, res: any) => {
    const businessId = String(req.params.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) {
      return res.status(400).json({ error: "Invalid business reference." });
    }
    const body = validateBody(
      z.object({
        title: z.string().trim().min(1).max(180).optional(),
        description: z.string().trim().max(1000).optional(),
      }).strict(),
      req,
      res,
    );
    if (!body) return;
    try {
      await assertBusinessRoleAccess(req.user.id, businessId, {
        customerRoles: [],
        platformPermissions: ["delivery", "approvals"],
      });
      const [{ data: business, error: businessError }, { data: website, error: websiteError }, { data: project, error: projectError }] = await Promise.all([
        supabaseAdmin.from("businesses").select("id,name,lifecycle_stage").eq("id", businessId).maybeSingle(),
        supabaseAdmin.from("websites").select("id,status,updated_at").eq("business_id", businessId).eq("is_primary",true).maybeSingle(),
        supabaseAdmin.from("projects").select("id,status").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (businessError) throw businessError;
      if (!business) return res.status(404).json({ error: "Business not found." });
      if (websiteError) throw websiteError;
      if (!website) return res.status(409).json({ error: "Create a website draft before requesting customer approval." });
      if (projectError) console.warn("Approval project lookup failed:", projectError.message);
      if (business.lifecycle_stage && !canTransitionLifecycle(business.lifecycle_stage, "customer_review")) {
        return res.status(409).json({ error: `The business cannot enter customer review from “${business.lifecycle_stage}”.` });
      }

      const now = new Date().toISOString();
      const previewUrl = `${publicAppUrl()}/w/${businessId}?draft=1&website=${website.id}`;
      const versionLabel = `Website review · ${new Date().toLocaleDateString("en-GB")}`;
      const { data: existing } = await supabaseAdmin
        .from("customer_approvals")
        .select("id")
        .eq("business_id", businessId)
        .eq("website_id", website.id)
        .eq("status", "pending")
        .order("requested_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const approvalPayload = {
        business_id: businessId,
        project_id: project?.id || null,
        website_id: website.id,
        approval_type: "website_review",
        title: body.title || `Approve ${business.name} website`,
        description: body.description || "Review the current website version. Approve it for launch or send one consolidated change request.",
        version_label: versionLabel,
        preview_url: previewUrl,
        requested_by: req.user.id,
        requested_at: now,
        updated_at: now,
      };
      let approval: any;
      if (existing?.id) {
        const { data, error } = await supabaseAdmin
          .from("customer_approvals")
          .update(approvalPayload)
          .eq("id", existing.id)
          .select("*")
          .single();
        if (error) throw error;
        approval = data;
      } else {
        const { data, error } = await supabaseAdmin
          .from("customer_approvals")
          .insert(approvalPayload)
          .select("*")
          .single();
        if (error) throw error;
        approval = data;
      }

      if (project?.id) {
        await supabaseAdmin.from("projects").update({ status: "customer_review", updated_at: now }).eq("id", project.id);
      }
      await supabaseAdmin.from("businesses").update({
        lifecycle_stage: "customer_review",
        lifecycle_stage_changed_at: now,
        customer_review_started_at: now,
        customer_review_sent_at: now,
      }).eq("id", businessId);

      return res.json({ success: true, approval });
    } catch (error: any) {
      if (ACCESS_ERRORS.includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("[Approval Request] Failed:", error?.message || error);
      return res.status(503).json({ error: "Customer approval request could not be created." });
    }
  });

  app.post("/api/customer/approvals/:approvalId/respond", authenticate, async (req: any, res: any) => {
    const approvalId = String(req.params.approvalId || "");
    if (!UUID_SCHEMA.safeParse(approvalId).success) {
      return res.status(400).json({ error: "Invalid approval reference." });
    }
    const body = validateBody(
      z.object({
        status: z.enum(["approved", "changes_requested"]),
        notes: z.string().trim().max(5000).optional().nullable(),
        items: z.array(z.object({
          page: z.string().trim().max(160).optional().nullable(),
          section: z.string().trim().max(160).optional().nullable(),
          request: z.string().trim().min(1).max(3000),
        }).strict()).max(25).optional(),
      }).superRefine((value, ctx) => {
        if (value.status === "changes_requested" && !String(value.notes || "").trim() && !(value.items || []).length) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Describe the changes you need.", path: ["notes"] });
        }
      }),
      req,
      res,
    );
    if (!body) return;
    try {
      const { data: approval, error: approvalError } = await supabaseAdmin
        .from("customer_approvals")
        // Only read the routing and ownership fields needed to authorize the caller.
        // Approval content and customer notes stay out of the pre-authorization read.
        .select("id,business_id,project_id,website_id,status")
        .eq("id", approvalId)
        .maybeSingle();
      if (approvalError) throw approvalError;
      if (!approval) return res.status(404).json({ error: "Approval request not found." });
      await assertBusinessRoleAccess(req.user.id, approval.business_id, {
        customerRoles: ["business_admin", "staff", "client"],
        platformPermissions: ["approvals"],
      });

      const nextLifecycleStage = body.status === "approved" ? "launch_ready" : "design_build";
      const { data: businessLifecycle, error: businessLifecycleError } = await supabaseAdmin
        .from("businesses")
        .select("lifecycle_stage")
        .eq("id", approval.business_id)
        .maybeSingle();
      if (businessLifecycleError) throw businessLifecycleError;
      if (businessLifecycle?.lifecycle_stage && !canTransitionLifecycle(businessLifecycle.lifecycle_stage, nextLifecycleStage)) {
        return res.status(409).json({ error: `The business cannot move from “${businessLifecycle.lifecycle_stage}” to “${nextLifecycleStage}”.` });
      }

      const now = new Date().toISOString();
      const { data: updated, error: updateError } = await supabaseAdmin
        .from("customer_approvals")
        .update({
          status: body.status,
          customer_notes: body.notes || null,
          responded_by: req.user.id,
          responded_at: now,
          updated_at: now,
        })
        .eq("id", approvalId)
        .select("*")
        .single();
      if (updateError) throw updateError;

      if (approval.project_id) {
        await supabaseAdmin.from("projects").update({
          status: body.status === "approved" ? "approved" : "changes_requested",
          updated_at: now,
        }).eq("id", approval.project_id);
      }

      if (body.status === "changes_requested") {
        const changeItems = (body.items || []).length ? body.items || [] : [{ page: null, section: null, request: String(body.notes || "").trim() }];
        const changeRows = changeItems.map((item: any, index: number) => ({
          id: salesRecordId(`approval-change:${approvalId}:${index}`),
          business_id: approval.business_id, profile_id: req.user.id, website_id: approval.website_id || null,
          request_type: "website_approval_change", update_category: "website_approval", priority: "launch_blocker", status: "submitted",
          consumes_allowance: false,
          title: [item.page, item.section].filter(Boolean).length
            ? `Approval change · ${[item.page, item.section].filter(Boolean).join(" · ")}`
            : "Website approval change",
          details: item.request, client_request_id: `approval:${approvalId}:${index}`, submitted_at: now,
          customer_draft: { approvalId, websiteId: approval.website_id || null, projectId: approval.project_id || null, page: item.page || null, section: item.section || null, request: item.request },
          updated_at: now,
        }));
        const { error: changeError } = await supabaseAdmin.from("monthly_update_requests").upsert(changeRows, { onConflict: "id" });
        if (changeError) throw changeError;
      }

      if (body.status === "approved") {
        await supabaseAdmin.from("businesses").update({
          lifecycle_stage: "launch_ready",
          lifecycle_stage_changed_at: now,
          customer_approved_at: now,
          launch_ready_at: now,
        }).eq("id", approval.business_id);
      } else {
        await supabaseAdmin.from("businesses").update({
          lifecycle_stage: "design_build",
          lifecycle_stage_changed_at: now,
          customer_feedback_received_at: now,
        }).eq("id", approval.business_id);
      }

      return res.json({ success: true, approval: updated });
    } catch (error: any) {
      if (ACCESS_ERRORS.includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("[Customer Approval Response] Failed:", error?.message || error);
      return res.status(503).json({ error: "Your approval response could not be saved." });
    }
  });

}
