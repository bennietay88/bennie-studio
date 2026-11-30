export const writeAdminUserAudit = async (
  supabaseAdmin: any,
  req: any,
  actionType: string,
  target: { id: string; label?: string | null },
  metadata: Record<string, unknown> = {},
) => {
  const { error } = await supabaseAdmin
    .from("admin_action_audit_logs")
    .insert({
      actor_user_id: req.user.id,
      actor_email: req.user.email || null,
      action_type: actionType,
      target_type: "user",
      target_id: target.id,
      target_label: target.label || target.id,
      metadata,
    });
  if (error) {
    console.warn(`[Admin User Lifecycle] Audit log skipped for ${actionType}: ${error.message}`);
  }
};
