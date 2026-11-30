export type AdminAccountLifecycleDependencies = {
  app: any;
  authenticate: any;
  superAdminOnly: any;
  UUID_SCHEMA: any;
  validateBody: any;
  z: any;
  supabaseAdmin: any;
  subscriptionAllowsPermanentDeletion: (status: unknown) => boolean;
  safeErrorMessage: (error: unknown) => string;
};
