import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderTransactionalTemplate, demoTransactionalContext } from "../src/lib/transactionalEmailTemplates.ts";

const salesRoutes = readFileSync("server/salesAutomationRoutes.ts", "utf8");
const api = readFileSync("api/index.ts", "utf8");
const profileProvisioning = readFileSync("server/profileProvisioningRoutes.ts", "utf8");
const checkout = readFileSync("server/publicCheckoutRoutes.ts", "utf8");
const customerApprovalRoutes = readFileSync("server/customerApprovalRoutes.ts", "utf8");
const launchReadinessRoutes = readFileSync("server/launchReadinessRoutes.ts", "utf8");
const customerCheckoutRoutes = readFileSync("server/customerCheckoutRoutes.ts", "utf8");
const sales = readFileSync("server/salesOperations.ts", "utf8");
const salesInbox = readFileSync("server/salesInboxRoutes.ts", "utf8");
const prospectLifecycleRoutes = readFileSync("server/prospectLifecycleRoutes.ts", "utf8");
const prospectConversionRoutes = readFileSync("server/prospectConversionRoutes.ts", "utf8");
const prospects = readFileSync("src/components/SuperAdmin/ProspectExplorer.tsx", "utf8");
const onboarding = readFileSync("src/components/SuperAdmin/ClientOnboarding.tsx", "utf8");
const approvals = readFileSync("src/components/CustomerApprovals.tsx", "utf8");
const pricing = readFileSync("src/components/Pricing.tsx", "utf8");
const previewOrder = readFileSync("src/components/PreviewOrderPage.tsx", "utf8");
const policies = readFileSync("src/components/Policies.tsx", "utf8");
const proposals = readFileSync("src/components/PublicProposalPage.tsx", "utf8");
const commercialCatalogue = readFileSync("src/components/SuperAdmin/CommercialCatalogue.tsx", "utf8");
const prospectPreview = readFileSync("src/components/ProspectPreviewPage.tsx", "utf8");
const checkoutStatus = readFileSync("src/components/CheckoutStatusPage.tsx", "utf8");
const publicChrome = readFileSync("src/components/PublicSiteChrome.tsx", "utf8");
const appRoutes = readFileSync("src/components/PrivateDashboardRoutes.tsx", "utf8");
const hardeningMigration = readFileSync("supabase/migrations/20260927070000_commercial_launch_hardening.sql", "utf8");
const finalLaunchQa = readFileSync("server/finalLaunchQa.ts", "utf8");
const commercialLifecycleE2e = readFileSync("e2e/commercial-lifecycle.spec.ts", "utf8");
const commercialLiveSmoke = readFileSync("scripts/commercial-live-smoke.mjs", "utf8");

test("prospect engagement API exposes messages and tasks", () => {
  assert.match(salesInbox, /\/api\/admin\/prospects\/:prospectId\/engagement/);
  assert.match(salesInbox, /sales_messages/);
  assert.match(salesInbox, /sales_tasks/);
  assert.match(prospects, /Sales Inbox/);
  assert.match(prospects, /Client reply/);
});

test("direct outreach can reply to a stored inbound message", () => {
  assert.match(sales, /replyToMessageId\?: string \| null/);
  assert.match(sales, /reply_to_message_id: replyToMessageId/);
  assert.match(salesRoutes, /replyToMessageId: UUID_SCHEMA\.optional\(\)\.nullable\(\)/);
  assert.match(prospects, /const replyToMessageId = prepared \? prepared\.replyToMessageId \?\? null : outreachReplyToMessageId/);
  assert.match(prospects, /observation: replyToMessageId \? "" :/);
  assert.match(sales, /const observation = replyToMessageId \? "" : \(input\.observation\?\.trim\(\) \|\| ""\)/);
});

test("prospect conversion creates the connected customer handoff", () => {
  assert.match(api, /registerProspectConversionRoutes\(/);
  assert.match(prospectConversionRoutes, /\/api\/admin\/prospects\/:prospectId\/convert/);
  assert.match(prospectConversionRoutes, /prospect-business:/);
  assert.match(prospectConversionRoutes, /Awaiting customer onboarding/);
  assert.match(prospectConversionRoutes, /awaiting_onboarding/);
  assert.match(api, /registerProfileProvisioningRoutes\(/);
  assert.match(profileProvisioning, /claimPendingCustomerBusiness/);
  assert.match(api, /customer-onboarding-/);
  assert.match(api, /renderTransactionalTemplate\("onboarding", await loadTransactionalTemplate\(supabaseAdmin,"onboarding"\)/);
  const invite = renderTransactionalTemplate("onboarding", null, demoTransactionalContext, "https://app.bennietay.com/onboarding");
  assert.match(invite.html, /Start onboarding/);
  assert.match(invite.html, /href="https:\/\/app\.bennietay\.com\/onboarding"/);
  assert.match(invite.text, /Start onboarding: https:\/\/app\.bennietay\.com\/onboarding/);
  assert.match(prospects, /Convert to Customer/);
  assert.match(prospects, /Create Customer Workspace/);
});

test("preview-to-outreach workflow is visible in the prospect table", () => {
  assert.match(prospects, /Prepare & Email/);
  assert.match(prospects, /preview_generated_at/);
  const start = prospects.indexOf("const preparePreviewAndEmail =");
  const end = prospects.indexOf("const convertProspect =", start);
  const introAction = prospects.slice(start, end);
  assert.match(introAction, /await openOutreachComposer\(prospect\)/);
  assert.match(prospects, /await ensureProspectPreview\(targetProspect\)/);
  assert.match(prospects, /const generatedUrl = await ensureProspectPreview\(targetProspect\)/);
  const composerStart=prospects.indexOf("const openOutreachComposer =");
  const composerEnd=prospects.indexOf("const convertProspect =",composerStart);
  assert.match(prospects.slice(composerStart,composerEnd), /ensureProspectPreview\(targetProspect\)/);
  const composer = prospects.slice(composerStart,composerEnd);
  assert.match(composer, /if \(required === "design"\) \{/);
  assert.match(composer, /setOutreachSubject\(draft\.subject\)/);
  assert.match(composer, /setOutreachBody\(draft\.body_text\)/);
  assert.doesNotMatch(composer, /await sendOutreach\(/);
  assert.match(prospects, /safeProspectFollowUpAsset\(\{ \.\.\.targetProspect, design_preview_url: generatedUrl \}, "design"\)/);
  assert.match(prospects, /if \(required === "design"\) \{\s*await sendOutreach\(\{/);
  assert.match(prospects, /setPreviewFallback\(previewFallbackCandidate\)/);
  assert.doesNotMatch(prospects, /Open website preview|I checked it — prepare follow-up|Generate and inspect preview/);
  assert.match(prospects, /\["closed","Closed"\]/);
});

test("approval requests and customer responses update lifecycle", () => {
  assert.match(api, /registerCustomerApprovalRoutes\(/);
  assert.match(api, /customerApprovalRoutes\.js/);
  assert.match(customerApprovalRoutes, /\/api\/admin\/businesses\/:businessId\/approval-request/);
  assert.match(customerApprovalRoutes, /\/api\/customer\/approvals\/:approvalId\/respond/);
  assert.match(customerApprovalRoutes, /lifecycle_stage: "launch_ready"/);
  assert.match(customerApprovalRoutes, /lifecycle_stage: "design_build"/);
  assert.match(customerApprovalRoutes, /\.select\("id,business_id,project_id,website_id,status"\)/);
  assert.match(approvals, /\/api\/customer\/approvals\//);
  assert.match(onboarding, /Request Approval/);
});

test("launch readiness combines delivery, approval, domain and live health checks", () => {
  assert.match(api, /registerLaunchReadinessRoutes\(/);
  assert.match(api, /launchReadinessRoutes\.js/);
  assert.match(launchReadinessRoutes, /\/api\/admin\/businesses\/:businessId\/launch-readiness/);
  assert.match(launchReadinessRoutes, /Customer onboarding complete/);
  assert.match(launchReadinessRoutes, /No broken website buttons\/links/);
  assert.match(launchReadinessRoutes, /Customer approved current version/);
  assert.match(launchReadinessRoutes, /Public website returns a successful HTML page/);
  assert.match(launchReadinessRoutes, /response\.status >= 200 && response\.status < 400/);
  assert.match(onboarding, /Launch QA/);
});


test("daily automation also performs lightweight published-site health monitoring", () => {
  assert.match(salesRoutes, /BennieStudio-HealthMonitor\/1\.0/);
  assert.match(salesRoutes, /website_health_checks/);
  assert.match(salesRoutes, /source: "daily_cron"/);
  assert.match(salesRoutes, /websiteHealthChecks:/);
});


test("sales inbox summaries surface reply preview, unread handling and follow-up tasks", () => {
  assert.match(salesInbox, /\/api\/admin\/sales-inbox/);
  assert.match(api, /registerProspectLifecycleRoutes\(/);
  assert.match(prospectLifecycleRoutes, /\/api\/admin\/prospects\/:prospectId\/follow-up/);
  assert.match(prospects, /Sales Reply Center/);
  assert.match(prospects, /No inbound sales replies yet/);
  assert.match(prospects, /Last send:/);
  assert.match(prospects, /Replied ·/);
  assert.match(prospects, /Mark handled/);
  assert.match(prospects, /formatDistanceToNowStrict/);
});

test("prospect conversion captures agreed commercial and contact terms", () => {
  assert.match(prospectConversionRoutes, /setupFee: z\.number/);
  assert.match(prospectConversionRoutes, /recurringFee: z\.number/);
  assert.match(prospectConversionRoutes, /commercialAgreement/);
  assert.match(prospects, /Setup fee/);
  assert.match(prospects, /Recurring fee/);
});

test("customer change requests become structured launch-blocking work items", () => {
  assert.match(customerApprovalRoutes, /website_approval_change/);
  assert.match(customerApprovalRoutes, /monthly_update_requests/);
  assert.match(approvals, /Page \(optional\)/);
  assert.match(approvals, /Section \(optional\)/);
});

test("launch readiness covers the full commercial launch checklist", () => {
  assert.match(launchReadinessRoutes, /Mobile\/responsive QA approved/);
  assert.match(launchReadinessRoutes, /No broken website buttons\/links/);
  assert.match(launchReadinessRoutes, /No broken images reported/);
  assert.match(launchReadinessRoutes, /Favicon configured/);
  assert.match(launchReadinessRoutes, /Privacy page present/);
  assert.match(launchReadinessRoutes, /Analytics\/tracking configured/);
  assert.match(launchReadinessRoutes, /Publication status:/);
});


test("admin-configured commitment is authoritative across catalogue, terms and checkout", () => {
  assert.match(checkout, /getMinimumTermMonths\(\{ minimumTermMonths: price\.minimum_term_months/);
  assert.doesNotMatch(checkout, /\[3, 6, 9, 12\]/);
  assert.match(prospects, /Defaults from Products & Pricing/);
  assert.match(customerCheckoutRoutes, /currentPrice\.minimum_term_months/);
  assert.match(commercialCatalogue, /source of truth used by public pricing, checkout, new proposals and the live Terms page/);
  assert.match(pricing, /getMinimumTermMonths\(pendingPrice\)/);
  assert.match(previewOrder, /getMinimumTermMonths\(price\)/);
  assert.match(policies, /Current configured commitment/);
  assert.doesNotMatch(proposals, /commitmentMonths \|\| 6/);
});

test("subscription checkout records explicit terms acceptance and business billing identity", () => {
  assert.match(customerCheckoutRoutes, /termsAccepted: z\.boolean\(\)\.optional\(\)/);
  assert.match(customerCheckoutRoutes, /resolvedProductSlug && checkoutBody\.type !== "credits" && checkoutBody\.termsAccepted !== true/);
  assert.match(customerCheckoutRoutes, /billing_address_collection: resolvedProductSlug \? "required" : "auto"/);
  assert.match(customerCheckoutRoutes, /tax_id_collection: \{ enabled: true \}/);
  assert.match(customerCheckoutRoutes, /termsVersion: resolvedProductSlug \? COMMERCIAL_TERMS_VERSION/);
  assert.match(pricing, /I confirm this scope/);
  assert.match(previewOrder, /I confirm this scope/);
  assert.match(proposals, /I confirm the scope/);
});

test("customer confidence flow makes evidence and managed handoff explicit", () => {
  assert.match(prospectPreview, /What we found/);
  assert.match(prospectPreview, /What changes/);
  assert.match(prospectPreview, /What stays grounded/);
  assert.match(prospectPreview, /After subscription/);
  assert.match(checkoutStatus, /Your managed project starts here/);
  assert.match(publicChrome, /companyRegistrationNumber/);
  assert.match(publicChrome, /businessAddress/);
});

test("customer approval access matches the client approval capability", () => {
  assert.match(appRoutes, /allowedRoles=\{\["business_admin", "staff", "client"\]\}[\s\S]{0,180}<CustomerApprovals \/>/);
});

test("customer approval response reads only ownership metadata before authorization", () => {
  const responseRoute = customerApprovalRoutes.match(/app\.post\("\/api\/customer\/approvals\/:approvalId\/respond"[\s\S]*$/);
  assert.ok(responseRoute, "approval response route should be present");
  assert.match(responseRoute[0], /\.select\("id,business_id,project_id,website_id,status"\)[\s\S]*?await assertBusinessRoleAccess/);
  assert.doesNotMatch(responseRoute[0].split("await assertBusinessRoleAccess")[0], /\.select\("\*"\)/);
});
test("launch hardening migration aligns negotiated terms and least-privilege RLS", () => {
  assert.match(hardeningMigration, /commercial_term_months >= 1 AND commercial_term_months <= 120/);
  assert.match(hardeningMigration, /has_platform_permission\('sales'/);
  assert.match(hardeningMigration, /DROP POLICY IF EXISTS "Customers respond to their approvals"/);
  assert.match(hardeningMigration, /Customer users create own update requests/);
});


test("customer onboarding access can be resent without recreating conversion records", () => {
  assert.match(api, /\/api\/admin\/businesses\/:businessId\/onboarding-invite/);
  assert.match(api, /deliverCustomerOnboardingInvite/);
  assert.match(onboarding, /Resend invite/);
  assert.match(onboarding, /Copy access link/);
});

test("final launch uses a fresh content-aware live crawler", () => {
  assert.match(launchReadinessRoutes, /runFinalLaunchCrawler/);
  assert.match(launchReadinessRoutes, /fresh_crawl/);
  assert.match(finalLaunchQa, /brokenResources/);
  assert.match(finalLaunchQa, /duplicate page slug/);
  assert.match(onboarding, /Fresh crawl:/);
});

test("deterministic commercial lifecycle e2e covers evidence, outreach, conversion, access, launch QA and approval", () => {
  assert.match(commercialLifecycleE2e, /api\/admin\/prospects\/\$\{prospectId\}\/website-review/);
  assert.match(commercialLifecycleE2e, /Prepare & Email/);
  assert.match(commercialLifecycleE2e, /Send email/);
  assert.match(commercialLifecycleE2e, /direction: "inbound"/);
  assert.match(commercialLifecycleE2e, /Create Customer Workspace/);
  assert.match(commercialLifecycleE2e, /Resend invite/);
  assert.match(commercialLifecycleE2e, /Launch QA/);
  assert.match(commercialLifecycleE2e, /Approve Version/);
  assert.match(commercialLifecycleE2e, /horizontal overflow/);
});

test("live commercial smoke is isolated and verifies the rendered website at launch viewports", () => {
  assert.match(commercialLiveSmoke, /refuses to mutate a prospect whose name is not explicitly marked E2E/);
  assert.match(commercialLiveSmoke, /chromium\.launch/);
  assert.match(commercialLiveSmoke, /data-website-page-nav/);
  assert.match(commercialLiveSmoke, /brokenImages/);
  assert.match(commercialLiveSmoke, /horizontal overflow/);
  assert.match(commercialLiveSmoke, /validateCommercialFixture\(process\.env\)/);
  assert.ok(commercialLiveSmoke.indexOf("validateCommercialFixture(process.env)") < commercialLiveSmoke.indexOf("const adminToken = await signIn"));
  assert.doesNotMatch(commercialLiveSmoke, /ALLOW_PRODUCTION_COMMERCIAL_E2E/);
  const guard = readFileSync("scripts/commercial-fixture-guard.mjs", "utf8");
  assert.match(guard, /COMMERCIAL_E2E_ISOLATED_PROJECT_REF/);
  assert.match(guard, /COMMERCIAL_E2E_CONFIRMED_ISOLATED/);
  assert.match(guard, /fxwjwnnqaczdhschqgef/);
});
