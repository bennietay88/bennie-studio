import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261113010447_hostinger_portal_vault_20261113.sql", import.meta.url), "utf8");
const resendMigration = readFileSync(new URL("../supabase/migrations/20261113053756_resend_portal_vault_20261113.sql", import.meta.url), "utf8");
const resendValidationFix = readFileSync(new URL("../supabase/migrations/20261113053926_resend_api_key_validation_fix_20261113.sql", import.meta.url), "utf8");
const multiResendMigration = readFileSync(new URL("../supabase/migrations/20261115062335_resend_multi_account_routing.sql", import.meta.url), "utf8");
const roleFix = readFileSync(new URL("../supabase/migrations/20261113022143_hostinger_vault_service_role_claim_fix_20261113.sql", import.meta.url), "utf8");
const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
const auditWorker = readFileSync(new URL("../server/auditJobService.ts", import.meta.url), "utf8");
const salesRoutes = readFileSync(new URL("../server/salesAutomationRoutes.ts", import.meta.url), "utf8");
const emailProviderRoutes = readFileSync(new URL("../server/emailProviderRoutes.ts", import.meta.url), "utf8");
const emailTestRoutes = readFileSync(new URL("../server/emailTestRoutes.ts", import.meta.url), "utf8");
const portal = readFileSync(new URL("../src/components/SuperAdmin/EmailProviderSettings.tsx", import.meta.url), "utf8");

test("Hostinger Vault secret is not exposed to anonymous or authenticated PostgREST callers", () => {
  assert.match(migration, /alter table public\.hostinger_smtp_settings enable row level security/i);
  assert.match(migration, /revoke all on table public\.hostinger_smtp_settings from public, anon, authenticated/i);
  assert.match(migration, /revoke all on function public\.get_hostinger_smtp_credentials\(\)\s+from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.get_hostinger_smtp_credentials\(\)\s+to service_role/i);
  assert.match(migration, /current_setting\('request\.jwt\.claim\.role', true\) is distinct from 'service_role'/);
});

test("Vault RPC hotfix uses Supabase JWT role and retains server-only grants", () => {
  assert.equal(roleFix.split("auth.role() is distinct from 'service_role'").length - 1, 2);
  assert.ok(roleFix.includes("revoke all on function public.save_hostinger_smtp_settings(text, text, integer, text) from public, anon, authenticated"));
  assert.ok(roleFix.includes("revoke all on function public.get_hostinger_smtp_credentials() from public, anon, authenticated"));
  assert.ok(roleFix.includes("grant execute on function public.get_hostinger_smtp_credentials() to service_role"));
});

test("Hostinger new mailbox requires its own SMTP secret", () => {
  assert.match(migration, /smtp_user <> v_user/);
  assert.match(migration, /A password is required when changing the mailbox/);
  assert.match(migration, /vault\.create_secret/);
  assert.match(migration, /vault\.update_secret/);
});

test("Hostinger admin endpoints authorize super admin and do not return the password", () => {
  assert.equal((emailProviderRoutes.match(/profile\?\.role\s*!==\s*"super_admin"/g) || []).length, 8);
  assert.match(emailProviderRoutes, /\.select\("smtp_user,from_email,smtp_port,updated_at"\)/);
  assert.doesNotMatch(emailProviderRoutes, /res\.json\([^\n]*smtp_password/);
  assert.match(emailProviderRoutes, /save_hostinger_smtp_settings/);
  assert.match(emailProviderRoutes, /verifyHostingerSmtp\(await loadHostingerSettings\(\)\)/);
  assert.match(api, /registerEmailProviderRoutes\(\{ app, authenticate, supabaseAdmin, getProfileForUser, refreshPlatformSettings/);
});

test("Portal sends secret once and never displays saved password", () => {
  assert.match(portal, /type="password"/);
  assert.match(portal, /setPassword\(" "\)|setPassword\(" "\.trim\(\)\)|setPassword\(""\)/);
  assert.match(portal, /\.\.\.\(password \? \{ password \} : \{\}\)/);
  assert.match(portal, /\/api\/admin\/email-providers\/hostinger/);
  assert.match(portal, /Leave blank to keep existing password/);
});

test("Resend API settings use encrypted Vault storage and deny direct client access", () => {
  assert.match(resendMigration, /alter table public\.resend_provider_settings enable row level security/i);
  assert.match(resendMigration, /revoke all on table public\.resend_provider_settings from public, anon, authenticated/i);
  assert.match(resendMigration, /revoke all on function public\.get_resend_provider_credentials\(\) from public,anon,authenticated/i);
  assert.match(resendMigration, /grant execute on function public\.get_resend_provider_credentials\(\) to service_role/i);
  assert.ok(resendMigration.includes("auth.role() is distinct from 'service_role'"));
  assert.ok(resendMigration.includes("vault.create_secret"));
  assert.ok(resendMigration.includes("vault.update_secret"));
  assert.match(multiResendMigration, /create table if not exists public\.resend_provider_accounts/i);
  assert.match(multiResendMigration, /create table if not exists public\.resend_provider_assignments/i);
  assert.match(multiResendMigration, /revoke all on function public\.get_resend_provider_credentials_for_purpose\(text\) from public,anon,authenticated/i);
  assert.match(multiResendMigration, /delete from vault\.secrets where id=v_secret_id/i);
});

test("Resend portal configuration is server-only and covers all server-side sending paths", () => {
  assert.match(api, /supabaseAdmin\.rpc\("get_resend_provider_credentials_for_purpose"/);
  assert.match(emailProviderRoutes, /supabaseAdmin\.rpc\("save_resend_provider_account"/);
  assert.match(emailProviderRoutes, /app\.put\("\/api\/admin\/email-providers\/resend\/accounts", authenticate/);
  assert.match(emailProviderRoutes, /app\.put\("\/api\/admin\/email-providers\/resend\/assignments\/\:purpose", authenticate/);
  assert.match(emailProviderRoutes, /app\.delete\("\/api\/admin\/email-providers\/resend\/accounts\/\:accountId", authenticate/);
  assert.match(emailProviderRoutes, /clearResendConfigCache\(\)/);
  assert.match(api, /getResendProvider\("sales"\)/);
  assert.match(auditWorker, /getResendProvider\("sales"\)/);
  assert.match(auditWorker, /sendConfiguredEmail\("sales",/);
  assert.match(auditWorker, /deliveryProviderId=String\(data.id\)/);
  assert.match(auditWorker, /requested-website-audit-/);
  assert.doesNotMatch(api, /getResend\(\)/);
  assert.match(portal, /Add Resend account/);
  assert.match(portal, /Transactional email provider/);
  assert.match(portal, /Outreach email · Resend/);
  assert.match(portal, /assignments\/sales/);
  assert.match(portal, /Check API access/);
  assert.match(portal, /selectDeliveryProvider/);
  assert.doesNotMatch(portal, /Transactional email account|Sales follow-ups account/);
  assert.match(api, /const sendConfiguredEmail = async/);
  assert.match(api, /registerEmailTestRoutes\(\{ app, authenticate, rateLimit, getProfileForUser, EMAIL_SCHEMA, sendConfiguredEmail \}\)/);
  assert.match(emailTestRoutes, /sendConfiguredEmail\("transactional", \{\s*to: recipient,\s*subject: TEST_EMAIL_SUBJECT,\s*html: TEST_EMAIL_HTML/);
  assert.match(api, /sendConfiguredEmail\("sales", \{ to, subject, html \}\)/);
  assert.match(portal, /setResendApiKey\(""\)/);
  assert.match(portal, /Leave blank to keep saved key/);
});

test("Resend key validation hotfix avoids PostgreSQL excessive regex repetition bound", () => {
  assert.ok(resendValidationFix.includes("length(p_api_key) > 259"));
  assert.ok(resendValidationFix.includes("length(p_api_key) < 15"));
  assert.ok(!resendValidationFix.includes("{12,256}"));
});

test("Resend-only manual sends retain server authorization and suppression", () => {
  const direct = api.slice(api.indexOf("const sendDirectSalesEmail = async"), api.indexOf("createWebsiteAuditService(supabaseAdmin)", api.indexOf("const sendDirectSalesEmail = async")));
  assert.match(direct, /message\.provider_payload\?\.directSend !== true/);
  assert.match(direct, /message\.provider_payload\?\.manualProspectEmail !== true && message\.provider_payload\?\.recipientPermissionVerified !== true/);
  assert.match(direct, /CONTACT_PERMISSION_NOT_VERIFIED/);
  assert.doesNotMatch(direct, /consent_timestamp|consent_source|marketing_consent/);
  assert.match(salesRoutes, /recipientPermissionConfirmed: z\.boolean\(\)\.optional\(\)/);
  assert.match(salesRoutes, /canManageSalesOperations\(profile\)/);
  assert.match(direct, /await isSalesSuppressed\(supabaseAdmin, target\)/);
  assert.doesNotMatch(direct, /sendHostingerMail\(/);
  assert.match(direct, /getResendProvider\("sales"\)/);
  assert.match(api, /purpose !== "sales" && selectEmailProvider\(setting\) === "hostinger"/);
});

test("Single, lab and bulk sends rely on server-verified permission with explicit bulk review", () => {
  const operations = readFileSync(new URL("../server/salesOperations.ts", import.meta.url), "utf8");
  const prospectUi = readFileSync(new URL("../src/components/SuperAdmin/ProspectExplorer.tsx", import.meta.url), "utf8");
  const labUi = readFileSync(new URL("../src/components/SuperAdmin/OutreachLab.tsx", import.meta.url), "utf8");
  const bulkIntro = readFileSync(new URL("../src/components/SuperAdmin/ManualBulkProspectIntros.tsx", import.meta.url), "utf8");
  const bulkFollowUp = readFileSync(new URL("../src/components/SuperAdmin/ManualBulkProspectFollowUps.tsx", import.meta.url), "utf8");
  assert.match(operations, /salesEmailPermissionBlockReason\(prospect, new Date\(now\)\)/);
  assert.match(operations, /recipientPermissionVerified:/);
  assert.match(operations, /CONTACT_PERMISSION_NOT_VERIFIED/);
  assert.doesNotMatch(prospectUi, /recipientPermissionConfirmed/);
  assert.doesNotMatch(labUi, /recipientPermissionConfirmed/);
  for (const bulk of [bulkIntro, bulkFollowUp]) {
    assert.doesNotMatch(bulk, /recipientPermissionConfirmed|permissionConfirmed|InlineRecipientPermission|Recipient Consent Import/);
    assert.match(bulk, /if\s*\(\s*sending\s*\|\|\s*finished\s*\|\|\s*loading\s*\|\|\s*!(?:ready|sendable)\.length\s*\|\|\s*loadError(?:\s*\|\|\s*dispatchLock\.current)?\s*\)\s*return;/);
    assert.match(bulk, /Authorization: "Bearer " \+ session.access_token/);
    assert.match(bulk, /dispatchLock\.current\s*=\s*true/);
    assert.match(bulk, /executeBulkOutreach\((?:ready|sendable),/);
    assert.match(bulk, /submitOutreachRequest\(/);
    const bulkResults = readFileSync("src/lib/bulkOutreachResults.ts", "utf8");
    assert.match(bulkResults, /CONTACT_PERMISSION_NOT_VERIFIED/);
    assert.match(bulkResults, /Authorization:\s*"Bearer "\s*\+\s*token/);
    assert.match(bulkResults, /eligibilityCodes\.has\(code\)/);
    assert.match(bulk, /onClick=\{\s*\(\)\s*=>\s*void\s*(?:sendSelected|previewAllAndSend|portfolioAllAndSend)\(\)\s*\}/);
  }
  assert.match(operations, /OUTREACH_TOO_SOON/);
  assert.match(operations, /CONTACT_SUPPRESSED/);
});

test("Resend access check uses the assigned sales credential without sending or returning contents",()=>{
 const check=emailProviderRoutes.slice(emailProviderRoutes.indexOf('app.post("/api/admin/email-providers/resend/check"'),emailProviderRoutes.indexOf('app.put("/api/admin/email-providers/resend/accounts"'));
 assert.match(check,/profile\?\.role\s*!==\s*"super_admin"/);
 assert.match(check,/get_resend_provider_credentials_for_purpose/);
 assert.match(check,/p_purpose:"sales"/);
 assert.match(check,/https:\/\/api\.resend\.com\/emails\/receiving\?limit=1/);
 assert.doesNotMatch(check,/\.emails\.send\(|res\.json\(\{[^\n]*api_key/);
 assert.match(check,/res\.json\(\{ok:true,receivingAccess:true\}\)/);
});
