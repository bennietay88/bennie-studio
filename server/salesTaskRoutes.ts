import type { Express } from "express";
import { z } from "zod";
import { salesRecordId, canManageSalesOperations } from "./salesOperations.js";
import { syncProspectNextFollowUp } from "./prospectFollowUps.js";
import { handleProfileAccessError } from "./businessAccess.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
};

export function registerSalesTaskRoutes({ app, authenticate, supabaseAdmin, getProfileForUser, validateBody, uuidSchema }: Dependencies) {
  app.post("/api/admin/prospects/:prospectId/follow-up", authenticate, async (req: any, res: any) => {
    const prospectId = String(req.params.prospectId || "");
    if (!uuidSchema.safeParse(prospectId).success) return res.status(400).json({ error: "Invalid prospect ID" });
    const body = validateBody(z.object({
      dueAt: z.string().datetime({ offset: true }).nullable(),
      note: z.string().trim().max(1000).optional().nullable(),
    }).strict(), req, res);
    if (!body) return;
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const taskId = body.dueAt ? salesRecordId(`manual-follow-up:${prospectId}:${body.dueAt.slice(0, 10)}`) : null;
      const {data,error}=await supabaseAdmin.rpc("schedule_prospect_manual_followup",{
        p_prospect_id:prospectId,
        p_actor_id:req.user.id,
        p_task_id:taskId,
        p_due_at:body.dueAt,
        p_note:body.note||null,
      });
      if(error)throw error;
      return res.json(data);
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      const reason=String(error?.message||"");
      if(reason.includes("PROSPECT_FOLLOWUP_BLOCKED"))return res.status(409).json({error:"This prospect is archived, converted or closed. No follow-up was changed."});
      if(reason.includes("PGRST202")||reason.includes("function"))return res.status(503).json({error:"Follow-up database migration is not installed."});
      console.error("[Prospect Follow-up] Failed:", reason);
      return res.status(503).json({ error: "Follow-up could not be saved. No changes were confirmed." });
    }
  });

  app.patch("/api/admin/sales-tasks/:taskId", authenticate, async (req: any, res: any) => {
    const taskId = String(req.params.taskId || "");
    if (!uuidSchema.safeParse(taskId).success) {
      return res.status(400).json({ error: "Invalid task ID" });
    }
    const body = validateBody(
      z.object({
        status:z.enum(["open","completed","dismissed"]).optional(),
        notes:z.string().trim().max(2000).nullable().optional(),
        priority:z.enum(["high","medium","low"]).optional(),
        dueAt:z.string().datetime({offset:true}).nullable().optional(),
        expectedUpdatedAt:z.string().datetime({offset:true}).optional(),
        claimToMe:z.literal(true).optional(),
      }).strict(),
      req,
      res,
    );
    if (!body) return;
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) {
        return res.status(403).json({ error: "Sales access required" });
      }
      // Requested-review delivery is controlled by the actual audit delivery outcome.
      // The generic task completion action must not hide an unsent report.
      const {data:taskBefore,error:taskBeforeError}=await supabaseAdmin.from("sales_tasks").select("id,task_type,status,updated_at,lead_id,prospect_id,metadata").eq("id",taskId).maybeSingle();
      if(taskBeforeError)throw taskBeforeError;
      if(!taskBefore)return res.status(404).json({error:"Sales task not found"});
      if (body.claimToMe) {
        if (body.status !== undefined || body.notes !== undefined || body.priority !== undefined || body.dueAt !== undefined) {
          return res.status(400).json({ error: "Claim the task separately from editing its details." });
        }
        const metadata = taskBefore.metadata && typeof taskBefore.metadata === "object" && !Array.isArray(taskBefore.metadata)
          ? taskBefore.metadata
          : {};
        const assignedToId = typeof metadata.assignedToId === "string" ? metadata.assignedToId : "";
        if (assignedToId && assignedToId !== req.user.id) {
          return res.status(409).json({ error: "This task is already claimed by another operator." });
        }
        if (assignedToId === req.user.id) return res.json({ task: taskBefore });
        const claimedAt = new Date().toISOString();
        let claimMutation = supabaseAdmin.from("sales_tasks").update({
          metadata: {
            ...metadata,
            assignedToId: req.user.id,
            assignedAt: claimedAt,
            assignedById: req.user.id,
            source: metadata.source || "sales_task_claim",
            actorId: req.user.id,
          },
          updated_at: claimedAt,
        }).eq("id", taskId);
        if (taskBefore.updated_at) claimMutation = claimMutation.eq("updated_at", taskBefore.updated_at);
        const { data: claimedTask, error: claimError } = await claimMutation.select("*").maybeSingle();
        if (claimError) throw claimError;
        if (!claimedTask) return res.status(409).json({ error: "Task changed. Refresh before claiming it." });
        return res.json({ task: claimedTask });
      }
      if(taskBefore.task_type==="review_request_delivery"&&(body.status!==undefined||body.dueAt!==undefined||body.priority!==undefined))return res.status(409).json({error:"Resolve the website review's email delivery from the request. Its status updates from the recorded delivery outcome."});
      if(body.expectedUpdatedAt&&Date.parse(body.expectedUpdatedAt)!==Date.parse(taskBefore.updated_at))return res.status(409).json({error:"Task changed. Refresh before editing."});
      const updates:Record<string,unknown>={};
      if(body.status!==undefined)updates.status=body.status;
      if(body.notes!==undefined)updates.notes=body.notes;
      if(body.priority!==undefined)updates.priority=body.priority;
      if(body.dueAt!==undefined)updates.due_at=body.dueAt;
      if(!Object.keys(updates).length)return res.status(400).json({error:"No task changes supplied"});
      updates.updated_at=new Date().toISOString();
      updates.metadata={...(taskBefore.metadata&&typeof taskBefore.metadata==="object"?taskBefore.metadata:{}),source:taskBefore.metadata?.source||"sales_task_update",actorId:req.user.id};
      let mutation=supabaseAdmin.from("sales_tasks").update(updates).eq("id",taskId);
      if(taskBefore.updated_at)mutation=mutation.eq("updated_at",taskBefore.updated_at);
      const {data,error}=await mutation.select("*").maybeSingle();
      if (error) throw error;
      if (!data) return res.status(409).json({ error: "Task changed. Refresh before editing." });
      if (data.prospect_id && data.task_type === "follow_up") {
        await syncProspectNextFollowUp(supabaseAdmin, data.prospect_id);
      }
      if(data.lead_id&&data.task_type==="follow_up"){
        const {data:remaining,error:remainingError}=await supabaseAdmin.from("sales_tasks").select("due_at").eq("lead_id",data.lead_id).eq("task_type","follow_up").eq("status","open").not("due_at","is",null).order("due_at",{ascending:true}).limit(1);
        if(remainingError)throw remainingError;
        const {error:leadError}=await supabaseAdmin.from("leads").update({next_follow_up_at:remaining?.[0]?.due_at||null}).eq("id",data.lead_id);
        if(leadError)throw leadError;
      }
      return res.json({ task: data });
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      console.error("[Sales Task Update] Failed:", error?.message || error);
      return res.status(503).json({ error: "Sales task could not be updated." });
    }
  });
}
