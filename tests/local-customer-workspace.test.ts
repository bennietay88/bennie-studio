import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectCustomerLead,isReviewLead} from "../server/localCustomerWorkspace.js";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";
const read=(p:string)=>readFileSync(p,"utf8");
const lead={id:"12345678-1234-4234-8234-123456789abc",business_id:"tenant-1",email:"customer@example.com",name:"Example customer",raw_fields:{leadType:"website_audit",websiteUrl:"https://example.com",secret:"not-returned"},status:"new"};
const job={id:"12345678-1234-4234-8234-123456789abd",business_id:lead.business_id,job_type:"website_audit",status:"completed",payload:{leadId:lead.id,leadEmail:lead.email,shareCode:"ABCDEFGHIJKLMNOPQRSTUV"},result:{deliveryStatus:"sent",deliveryProviderId:"private-provider-id"}};
test("customer review links require the exact owner-matched request and secure key",()=>{
 const projected=projectCustomerLead(lead,{status:"completed",metadata:{deliveryStatus:"sent"}},job);
 assert.equal(projected.kind,"review");assert.equal(projected.review?.delivery,"sent");
 assert.equal(projected.review?.reportUrl,"https://app.bennietay.com/review/ABCDEFGHIJKLMNOPQRSTUV");
 assert.equal(projected.review?.providerIdRecorded,true);
 assert.equal(projected.firstResponseAt,undefined);
 assert.doesNotMatch(JSON.stringify(projected),/not-returned|private-provider-id/);
 for(const invalid of [{...job,business_id:"other"},{...job,payload:{...job.payload,leadEmail:"other@example.com"}},{...job,status:"processing"},{...job,payload:{...job.payload,shareCode:"bad",reportAccessKey:"bad"}}])assert.equal(projectCustomerLead(lead,undefined,invalid).review?.reportUrl,null);
});
test("review classification and delivery state do not imply a personal reply",()=>{
 assert.equal(isReviewLead(lead),true);assert.equal(isReviewLead({source_page:"/WEBSITE-AUDIT"}),true);assert.equal(isReviewLead({raw_fields:{leadType:"free_website_preview"}}),false);
 const pending=projectCustomerLead(lead,{status:"open",metadata:{jobStatus:"completed",deliveryStatus:"failed"},notes:"Provider not confirmed"});
 assert.equal(pending.review?.delivery,"failed");assert.equal(pending.review?.taskStatus,"open");assert.equal(pending.review?.reportUrl,null);assert.equal(pending.firstResponseAt,undefined);
});
test("local inbox routes preserve owner boundary and cannot delete leads or forge delivery",()=>{
 const id=lead.id;
 assert.equal(localWorkspaceApiAllowed("GET","/api/local-workspace/summary"),true);
 assert.equal(localWorkspaceApiAllowed("GET","/api/local-workspace/customers"),true);
 assert.equal(localWorkspaceApiAllowed("PATCH","/api/admin/leads/"+id+"/status"),true);
 assert.equal(localWorkspaceApiAllowed("PATCH","/api/admin/leads/"+id+"/archive"),true);
 assert.equal(localWorkspaceApiAllowed("DELETE","/api/admin/leads/"+id),false);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-workspace/customers"),false);
 const server=read("scripts/local-outreach-server.ts");
 assert.match(server,/registerLocalCustomerWorkspace\(\{app,db,authenticate,rateLimit\}\)/);
 const ui=read("src/components/SuperAdmin/LocalCustomerInbox.tsx");
 assert.match(ui,/I have actually contacted this customer/);
 assert.match(ui,/No email was sent by this action/);
 assert.doesNotMatch(ui,/sendConfiguredEmail\(|\.emails\.send\(/);
});
test("dashboard links and paginated review tasks use real shared records",()=>{
 const backend=read("server/localCustomerWorkspace.ts"),shell=read("src/localOutreachMain.tsx"),crm=read("src/components/LeadCRM.tsx");
 assert.match(backend,/count:"exact"/);assert.match(backend,/\.range\(start,end\)/);
 assert.match(backend,/raw_fields->adminArchive->>archivedAt/);
 assert.match(crm,/raw_fields->adminArchive->>archivedAt/);
 assert.match(backend,/\.eq\("task_type","review_request_delivery"\)\.eq\("status","open"\)/);
 assert.match(shell,/path="\/admin\/local_home"/);
 assert.match(shell,/path="\/admin\/local_customers"/);
 assert.match(shell,/Navigate to="\/admin\/local_home"/);
});
