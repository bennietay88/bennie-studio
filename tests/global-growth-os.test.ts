import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("global market foundation supports Malaysia Singapore and UK without rewriting historical money",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 for(const market of ["'MY'","'SG'","'GB'"])assert.ok(sql.includes(market));
 for(const currency of ["'MYR'","'SGD'","'GBP'"])assert.ok(sql.includes(currency));
 assert.match(sql,/Existing financial records were not converted or changed/);
 assert.match(sql,/SET market_code = CASE currency/);
 assert.doesNotMatch(sql,/UPDATE businessos\.businesses[\s\S]{0,600}SET[\s\S]*?currency = CASE/);
 const fallback=read("supabase/migrations/20261227133000_global_market_usd_fallback.sql");
 assert.match(fallback,/ALTER TABLE businessos\.businesses\s+ALTER COLUMN currency SET DEFAULT 'USD'/);
 assert.match(fallback,/SET currency='USD'[\s\S]*?WHERE market_code NOT IN \('MY','SG','GB'\)/);
 assert.doesNotMatch(fallback,/UPDATE businessos\.(money_records|performance_observations)/);
});

test("global growth intelligence is service-role only and owner-scoped",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 assert.match(sql,/studio_businessos_intelligence\(p_owner uuid\)/);
 assert.match(sql,/role='super_admin'/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.studio_businessos_intelligence\(uuid\) TO service_role/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.studio_businessos_intelligence\(uuid\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/studio_businessos_intelligence_action\(p_owner uuid,p_action jsonb\)/);
});

test("external actions remain approval-first and provider secrets are excluded from integration metadata",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 assert.match(sql,/approval_mode text NOT NULL DEFAULT 'owner_approval'/);
 assert.match(sql,/enabled boolean NOT NULL DEFAULT false/);
 assert.match(sql,/COMMENT ON TABLE businessos\.channel_integrations IS 'Provider connection metadata only\. Never store access tokens or secrets in this table\.'/);
 assert.match(sql,/COMMENT ON TABLE businessos\.competitor_observations IS 'Source-linked competitor observations; owner review required before action\.'/);
});

test("Business OS exposes authenticated intelligence routes and global UI",()=>{
 const routes=read("server/businessos/routes.ts");
 const schemas=read("server/businessos/schemas.ts");
 const ui=read("src/businessos/intelligence.tsx");
 const nav=read("src/businessos/BusinessOSRoutes.tsx");
 assert.match(routes,/app\.get\("\/api\/businessos\/intelligence",authenticate,superAdminOnly/);
 assert.match(routes,/sameOrigin\(requestFrom\(req\)\)/);
 assert.match(routes,/studio_businessos_intelligence_action/);
 assert.match(schemas,/marketCode:z\.enum\(\["MY","SG","GB","GLOBAL"\]\)/);
 assert.match(ui,/Revenue Leak Detector/);
 assert.match(ui,/Competitor Opportunity Radar/);
 assert.match(ui,/WhatsApp Business/);
 assert.match(nav,/path="intelligence"/);
});

test("financial operations accept local market currencies without combining them",()=>{
 const schemas=read("server/businessos/schemas.ts"),ui=read("src/businessos/operations.tsx");
 assert.match(schemas,/currency:z\.enum\(\["MYR","SGD","GBP","USD","EUR"\]\)/);
 for(const c of ["MYR","SGD","GBP"])assert.ok(ui.includes("<option>"+c+"</option>"));
 assert.ok(ui.includes('function localDate(currency:Business["currency"]="USD")'));
 assert.ok(ui.includes('currency:business?.currency||"USD"'));
 assert.ok(ui.includes('currency:b?.currency||"USD"'));
 const marketUi=read("src/businessos/intelligence.tsx");
 assert.ok(marketUi.includes('<option value="GLOBAL">Global / other · USD</option>'));
});


test("automation events are durable, idempotent and approval-first",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 assert.match(sql,/CREATE TABLE IF NOT EXISTS businessos\.domain_events/);
 assert.match(sql,/idempotency_key text NOT NULL UNIQUE/);
 assert.match(sql,/studio_businessos_process_events/);
 assert.match(sql,/externalActionsExecuted',0/);
 assert.match(sql,/approval_mode='owner_approval'/);
 assert.match(sql,/ON CONFLICT\(business_id,idempotency_key\) DO NOTHING/);
});

test("WhatsApp ingestion verifies consent state and blocks outbound sends without approval",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 const webhook=read("server/businessos/whatsappWebhook.ts");
 assert.match(sql,/consent_status text NOT NULL DEFAULT 'unknown'/);
 assert.match(sql,/RECIPIENT_CONSENT_REQUIRED/);
 assert.match(sql,/MESSAGE_APPROVAL_REQUIRED/);
 assert.match(sql,/studio_businessos_ingest_whatsapp/);
 assert.match(webhook,/x-hub-signature-256/);
 assert.match(webhook,/createHmac\("sha256"/);
 assert.match(webhook,/WHATSAPP_META_VERIFY_TOKEN/);
 assert.match(webhook,/META_APP_SECRET/);
 assert.doesNotMatch(webhook,/sendMessage|messages\.create/);
});


test("competitor radar pins DNS, restricts HTTPS, caps responses and never follows redirects",()=>{
 const monitor=read("server/businessos/competitorMonitor.ts");
 assert.match(monitor,/lookup\(host,\{all:true,verbatim:true\}\)/);
 assert.match(monitor,/records\.some\(r=>!publicIp\(r\.address\)\)/);
 assert.match(monitor,/url\.protocol!=="https:"/);
 assert.match(monitor,/512\*1024/);
 assert.match(monitor,/res\.statusCode!==200/);
 assert.match(monitor,/redirect/);
});


test("WhatsApp inbox uses an expiring service window and records marketing opt-in separately",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 const inbox=read("src/businessos/whatsappInbox.tsx");
 assert.match(sql,/service_window_expires_at/);
 assert.match(sql,/now\(\)\+interval '24 hours'/);
 assert.match(sql,/WHATSAPP_SERVICE_WINDOW_OR_OPT_IN_REQUIRED/);
 assert.match(sql,/studio_businessos_messaging_inbox/);
 assert.match(sql,/studio_businessos_messaging_action/);
 assert.match(inbox,/record_consent/);
 assert.match(inbox,/opt_out/);
 assert.match(inbox,/draft_reply/);
 assert.doesNotMatch(inbox,/sendMessage|messages\.create/);
});

test("Google Business Profile access remains online-only and token memory-only",()=>{
 const ui=read("src/businessos/googleProfile.tsx");
 const client=read("src/modules/seo/googleBusinessProfileClient.ts");
 assert.match(ui,/requestGoogleBusinessProfileAccessToken/);
 assert.match(ui,/listGoogleBusinessReviews/);
 assert.match(ui,/setToken\(""/);
 assert.match(ui,/Disconnect session/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage/);
 assert.match(client,/business\.manage/);
});

test("Global Growth migration is a single clean SQL section with safe webhook and competitor guards",()=>{
 const sql=read("supabase/migrations/20261227100000_global_growth_os_release_a.sql");
 const occurrences=(needle:string)=>sql.split(needle).length-1;
 assert.equal(occurrences("CREATE TABLE IF NOT EXISTS businessos.domain_events"),1);
 assert.equal(occurrences("CREATE OR REPLACE FUNCTION businessos.capture_growth_event"),1);
 assert.equal(occurrences("CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp"),1);
 assert.equal(occurrences("CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_action"),1);
 assert.ok(sql.includes("!~* '^https://[^/@[:space:]]+([/:?#].*)?$' OR length(coalesce(p_action->>'websiteUrl',''))>1000 THEN"));
 assert.ok(sql.includes("Enter a valid public HTTPS website URL."));
 assert.ok(sql.includes("service_window_expires_at=now()+interval '24 hours'"));
 assert.ok(sql.includes("SELECT w.business_id INTO v_business"));
 assert.ok(sql.includes("v_payload->>'watchlist_id'"));
 assert.ok(sql.trimEnd().endsWith("GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) TO service_role;"));
 assert.ok(read(".github/workflows/ci.yml").includes("global_growth_os_assertions.sql"));
});
