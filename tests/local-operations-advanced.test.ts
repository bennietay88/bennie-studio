import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extractResearchCandidates,LocalDraftInput,FinanceExportInput} from "../server/localAdvancedTools.js";
import {printableDocument,LocalPdfInput} from "../server/localDocumentTools.js";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";
const read=(p:string)=>readFileSync(p,"utf8");
test("directory discovery is bounded, deduplicated and source-linked without collecting contact addresses",()=>{
 const source="https://directory.example.com/members";
 const result=extractResearchCandidates('<a href="https://business.example/about">Example business</a><a href="https://business.example/contact">Duplicate</a><a href="mailto:person@example.com">Contact</a><a href="/local">Same site</a><a href="https://facebook.com/x">Social</a><a href="javascript:alert(1)">Unsafe</a>',source);
 assert.deepEqual(result,[{url:"https://business.example",source,label:"Example business"}]);
 const large=Array.from({length:100},(_,i)=>'<a href="https://business'+i+'.example">Candidate</a>').join("");
 assert.equal(extractResearchCandidates(large,source).length,50);
});
test("local PDF documents escape all user content and forbid remote assets",()=>{
 const html=printableDocument("<script>alert(1)</script>",'<img src="https://example.com/x">');
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>|<img/);
 assert.ok(html.includes("default-src 'none'"));
 assert.equal(LocalPdfInput.safeParse({title:"Report",body:"Findings"}).success,true);
 assert.equal(LocalPdfInput.safeParse({title:"Report",body:"x".repeat(48001)}).success,false);
});
test("local tool inputs and owner-only route allowlist constrain operations",()=>{
 assert.equal(LocalDraftInput.safeParse({model:"local-model:latest",kind:"seo",brief:"Verified business context"}).success,true);
 assert.equal(LocalDraftInput.safeParse({model:"x?host=remote",kind:"seo",brief:"Verified business context"}).success,false);
 assert.equal(FinanceExportInput.safeParse({from:"2026-12-01",to:"2026-12-15"}).success,true);
 for(const path of ["research","discover","draft","finance","pdf","screenshot"])assert.equal(localWorkspaceApiAllowed("POST","/api/local-operations/"+path),true,path);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-operations/restore"),false);
 assert.equal(localWorkspaceApiAllowed("POST","/api/webhooks/resend"),false);
});
test("customer local-preferred work never owns delivery and hosted fallback is bounded",()=>{
 const sql=read("supabase/migrations/20261215104000_local_customer_audit_precompute.sql");
 const api=read("api/index.ts"),worker=read("server/localOperationsWorker.ts"),hosted=read("server/auditJobService.ts");
 assert.match(sql,/a\.execution_policy='online_only'/);
 assert.match(sql,/seen_at>now\(\)-interval '12 seconds'/);
 assert.match(sql,/a\.locked_by=p_worker and a\.status='processing'/);
 assert.match(api,/publishJobToQstash\(job.id,preferLocalCalculation&&!existing\?25:0\)/);
 assert.match(hosted,/preparedReport\|\|await runWebsiteAudit/);
 assert.match(hosted,/sendConfiguredEmail\("sales",/);
 assert.match(worker,/leadId:null,leadEmail:null,requestId:candidate.job_id/);
 assert.doesNotMatch(worker,/sendConfiguredEmail\(|\.emails\.send\(/);
});
test("recovery only reclaims fenced internal audit leases and publishes in one transaction",()=>{
 const sql=read("supabase/migrations/20261215103000_fenced_local_audit_recovery.sql");
 assert.match(sql,/locked_by=p_worker and attempts=p_attempt for update/);
 assert.match(sql,/locked_by like 'local-ops-v2-%'/);
 assert.match(sql,/outreachAssetKind',''\)<>'design'/);
 assert.match(sql,/insert into public.audit_reports/);
 assert.match(sql,/update public.async_jobs set status='completed'/);
});
test("automatic campaigns stay local and retain mailbox proof, eligibility and quota",()=>{
 const scheduler=read("server/localCampaignAutomation.ts"),engine=read("server/salesOperations.ts"),api=read("api/index.ts");
 assert.doesNotMatch(scheduler,/await salesExecutionMode\(db\)!=="local"/);
 assert.match(scheduler,/FRESH_MAILBOX_PROBE_REQUIRED/);
 assert.match(scheduler,/salesEmailPermissionBlockReason\(latest,new Date\(\)\)/);
 assert.match(scheduler,/reserveDailyAttempt\(db,current.dailyLimit\)/);
 assert.match(scheduler,/intent\.content\.execution!=="local_only"/);
 assert.match(engine,/LOCAL_AUTOMATIC_FOLLOWUP_OWNS_SEQUENCE/);
 assert.match(api,/excludeLocalAutomatic:true/);
});
