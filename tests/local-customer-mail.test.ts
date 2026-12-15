import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifyCustomerReceipt,isStudioInboundReplyEligible,registerLocalCustomerMail} from "../server/localCustomerMail.js";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";
const read=(p:string)=>readFileSync(p,"utf8");
const id="12345678-1234-4234-8234-123456789abc";
test("reconciliation requires exact provider, recipient, content and attempt timing",()=>{
 const now=new Date().toISOString();
 const row={recipient:"customer@example.com",subject:"Your requested review",body_text:"Your requested report is ready.",attempted_at:now};
 const receipt={id,to:["customer@example.com"],subject:row.subject,text:row.body_text,created_at:now,last_event:"delivered"};
 assert.equal(verifyCustomerReceipt(receipt,row,id),true);
 for(const patch of [{id:"other"},{to:["other@example.com"]},{to:["customer@example.com","other@example.com"]},{subject:"Wrong"},{text:"Wrong"},{created_at:"2020-01-01"},{last_event:"failed"}])assert.equal(verifyCustomerReceipt({...receipt,...patch},row,id),false);
});
test("customer mail is explicitly owner-initiated, never a campaign or background queue",()=>{
 const api=read("server/localCustomerMail.ts"),sender=read("server/localResendSender.ts"),worker=read("server/salesOperations.ts");
 assert.match(api,/SEND CUSTOMER RESPONSE/);
 assert.match(api,/CHECKED PROVIDER HISTORY; SEND REQUESTED REVIEW/);
 assert.match(api,/previewHash!==input.previewHash/);
 assert.match(api,/await isSalesSuppressed\(db,lead.recipient\)/);
 assert.match(api,/status:"sending"/);
 assert.match(api,/status:uncertain\?"sending":"failed"/);
 assert.match(sender,/CUSTOMER_MESSAGE_NOT_RESERVED/);
 assert.match(sender,/CUSTOMER_MAIL_PROVIDER_REJECTED/);
 assert.match(worker,/query.in\("status", \["approved", "queued"\]\)/);
 for(const action of ["prepare-review","send","reconcile"])assert.equal(localWorkspaceApiAllowed("POST","/api/local-workspace/customers/"+id+"/"+action),true);
 assert.equal(localWorkspaceApiAllowed("GET","/api/local-workspace/customers/"+id+"/mail"),true);
 assert.equal(localWorkspaceApiAllowed("GET","/api/local-workspace/customers/"+id+"/send"),false);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-workspace/customers/"+id+"/bulk-send"),false);
});
test("repair is owner-matched, atomic and duplicate fenced",()=>{
 const sql=read("supabase/migrations/20261215112000_customer_request_mail_repair.sql");
 assert.match(sql,/customer_request_mail_one_uncertain/);
 assert.match(sql,/customer_request_review_one_live/);
 assert.match(sql,/j.business_id is distinct from l.business_id/);
 assert.match(sql,/l.raw_fields->>'websiteUrl' is distinct from j.payload->>'url'/);
 assert.match(sql,/extensions.gen_random_bytes\(32\)/);
 assert.match(sql,/revoke all on function public.prepare_requested_review_link\(uuid,uuid\) from public,anon,authenticated/);
 assert.match(sql,/deliveryStatus','sent','deliveryProviderId'/);
 assert.match(sql,/first_response_at=coalesce\(first_response_at,p_accepted_at\)/);
 assert.match(sql,/m.delivery_state in \('delivery_confirmed','bounced','complained','rejected','failed'\)/);
});
test("collapsed dashboard check-in no longer loads its form until opened; bundle budget unchanged",()=>{
 const dash=read("src/components/DashboardOverview.tsx"),budget=read("scripts/audit-bundle-budget.mjs");
 assert.match(dash,/const MonthlyCheckinForm = lazy\(\(\) => import\("\.\/CustomerOutcomes"\)/);
 assert.match(dash,/opened\s*&&\s*<React.Suspense/);
 assert.match(budget,/return 350_000 - bytes/);
 assert.match(dash,/import\("\.\.\/lib\/customerReportDownload"\)/);
});

test("admin direct reply eligibility is limited to verified studio intake",()=>{
 const lead={source_platform:"bennie_studio",source_page:"/website-audit?source=home",raw_fields:{leadType:"website_audit"}};
 assert.equal(isStudioInboundReplyEligible(lead),true);
 assert.equal(isStudioInboundReplyEligible({...lead,source_page:"/generate-preview",raw_fields:{leadType:"free_website_preview"}}),true);
 assert.equal(isStudioInboundReplyEligible({...lead,source_page:"/generate-preview?sales=1",raw_fields:{leadType:"free_website_preview"}}),false);
 assert.equal(isStudioInboundReplyEligible({...lead,source:"sales_preview"}),false);
 for(const patch of [{source_platform:"website"},{source_page:"/generate-preview?sales=1"},{raw_fields:{leadType:"sales_preview"}},{source_page:"https://other.example/website-audit"},{raw_fields:{}}])assert.equal(isStudioInboundReplyEligible({...lead,...patch}),false);
});
test("admin reply endpoints require additional authorization and expose no review repair",()=>{
 const registered=new Map<string,any[]>();const authenticate=()=>{},authorize=()=>{},limit=()=>{};
 const app={get:(p:string,...h:any[])=>registered.set("GET "+p,h),post:(p:string,...h:any[])=>registered.set("POST "+p,h)};
 registerLocalCustomerMail({app:app as any,db:{} as any,authenticate,rateLimit:()=>limit,provider:{} as any,adminReplyOnly:{authorize}});
 for(const [verb,path] of [["GET","mail"],["POST","send"],["POST","reconcile"]])assert.deepEqual(registered.get(verb+" /api/admin/leads/:leadId/"+path)?.slice(0,3),[authenticate,authorize,limit]);
 assert.equal(registered.has("POST /api/admin/leads/:leadId/prepare-review"),false);
});
test("lead detail exposes full text and requires explicit send approval",()=>{
 const ui=read("src/components/SuperAdmin/AdminLeadInbox.tsx"),detail=read("src/components/SuperAdmin/LeadEnquiryDetail.tsx");
 assert.match(ui,/View full enquiry/);assert.match(ui,/<LeadEnquiryDetail/);
 assert.match(detail,/whitespace-pre-wrap break-words/);assert.match(detail,/SEND CUSTOMER RESPONSE/);
 assert.match(detail,/!confirmed/);assert.match(detail,/requestId.current\?\?=crypto.randomUUID/);
 assert.match(detail,/result.status!=="accepted"/);
});
