import type { AdminAccountLifecycleDependencies } from "./adminAccountLifecycleTypes.js";
import { registerAdminBusinessLifecycleRoutes } from "./adminBusinessLifecycleRoutes.js";
import { registerAdminUserAccessRoutes } from "./adminUserAccessRoutes.js";
import { registerAdminUserDeletionRoutes } from "./adminUserDeletionRoutes.js";

export function registerAdminAccountLifecycleRoutes(deps: AdminAccountLifecycleDependencies) {
  registerAdminUserAccessRoutes(deps);
  registerAdminUserDeletionRoutes(deps);
  registerAdminBusinessLifecycleRoutes(deps);
}
