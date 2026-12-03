# Source inventory — S0 baseline

Source tree at bc507d2e74b448b31236a8e3d8d4045f31f8c88c. Git tree returned 1197 tracked files, not truncated. Counts include all tracked files in each directory, not only executable source.

| Directory | Tracked files |
|---|---:|
| server/ | 139 |
| src/ | 349 |
| api/ | 2 |
| tests/ | 231 |
| e2e/ | 25 |
| supabase/migrations/ | 145 |
| scripts/ | 26 |
| docs/ | 66 |

## Server route module inventory (86 files)

- `server/adminAccountLifecycleRoutes.ts`
- `server/adminBusinessLifecycleRoutes.ts`
- `server/adminCommercialCatalogueRoutes.ts`
- `server/adminContractRoutes.ts`
- `server/adminLeadOperationsRoutes.ts`
- `server/adminOperationsRoutes.ts`
- `server/adminRevenueHealthRoutes.ts`
- `server/adminTerminationExportRoutes.ts`
- `server/adminUserAccessRoutes.ts`
- `server/adminUserDeletionRoutes.ts`
- `server/affiliateRoutes.ts`
- `server/aiCreditBalanceSyncRoutes.ts`
- `server/asyncJobRoutes.ts`
- `server/commercialReleaseRoutes.ts`
- `server/customDomainResolveRoutes.ts`
- `server/customerAccountDeletionRoutes.ts`
- `server/customerAiGenerationRoutes.ts`
- `server/customerAiUsageRoutes.ts`
- `server/customerAppointmentRoutes.ts`
- `server/customerApprovalRoutes.ts`
- `server/customerBillingPortalRoutes.ts`
- `server/customerCheckoutRoutes.ts`
- `server/customerCheckoutStatusRoutes.ts`
- `server/customerLeadRoutes.ts`
- `server/customerManagedServiceRoutes.ts`
- `server/customerOffboardingRoutes.ts`
- `server/customerOnboardingCompletionRoutes.ts`
- `server/customerSubscriptionRoutes.ts`
- `server/dashboardSummaryRoutes.ts`
- `server/emailProviderRoutes.ts`
- `server/emailTestRoutes.ts`
- `server/financeRoutes.ts`
- `server/googlePlacesRoutes.ts`
- `server/integrationApiKeyRoutes.ts`
- `server/internalAiDraftRoutes.ts`
- `server/internalRoleTestRoutes.ts`
- `server/launchReadinessRoutes.ts`
- `server/leadWebhookRoutes.ts`
- `server/monthlyGrowthReportRoutes.ts`
- `server/otcWaiverRoutes.ts`
- `server/outreachCompletionRoutes.ts`
- `server/pendingCancellationRoutes.ts`
- `server/platformLeadRoutes.ts`
- `server/platformMetricsRoutes.ts`
- `server/platformSiteCmsRoutes.ts`
- `server/platformTrafficRoutes.ts`
- `server/previewIntakeRoutes.ts`
- `server/primaryCustomDomainRoutes.ts`
- `server/profileProvisioningRoutes.ts`
- `server/proposalRoutes.ts`
- `server/prospectConsentImportRoutes.ts`
- `server/prospectConversionRoutes.ts`
- `server/prospectImportRoutes.ts`
- `server/prospectLifecycleRoutes.ts`
- `server/publicCallBookingRoutes.ts`
- `server/publicCheckoutRoutes.ts`
- `server/publicCommercialRoutes.ts`
- `server/publicFunnelCheckoutRoutes.ts`
- `server/publicFunnelRoutes.ts`
- `server/publicLeadCaptureRoutes.ts`
- `server/publicLeadInteractionRoutes.ts`
- `server/publicPortfolioLeadRoutes.ts`
- `server/publicPreviewPublisherRoutes.ts`
- `server/publicProspectPreviewRoutes.ts`
- `server/publicSiteConfigRoutes.ts`
- `server/publicUnsubscribeRoutes.ts`
- `server/publicWebsiteAuditRoutes.ts`
- `server/salesAutomationRoutes.ts`
- `server/salesInboxRoutes.ts`
- `server/salesTaskRoutes.ts`
- `server/seo/adminRoutes.ts`
- `server/seo/customerRoutes.ts`
- `server/stripeConnectRoutes.ts`
- `server/stripeWebhookRoutes.ts`
- `server/studioShowcaseRoutes.ts`
- `server/systemStatusRoutes.ts`
- `server/teamMemberRoutes.ts`
- `server/websiteAddonRoutes.ts`
- `server/websiteBackupRoutes.ts`
- `server/websiteDomainRoutes.ts`
- `server/websiteHandoverExportRoutes.ts`
- `server/websiteHealthRoutes.ts`
- `server/websiteOperationsRoutes.ts`
- `server/websitePortfolioRoutes.ts`
- `server/websiteReleaseRoutes.ts`
- `server/websiteRevisionRoutes.ts`

This is a file inventory, not an enumerated HTTP route/authorization matrix. Extract exact HTTP methods and paths, service-role access and role gates from the composition root and every route module before certifying coverage. Map actual Supabase policies, Stripe/AI provider boundaries, deployed domains, queues and all frontend routes to the inventory.
