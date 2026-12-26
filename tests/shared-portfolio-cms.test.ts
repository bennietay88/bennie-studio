import assert from "node:assert/strict";
import test from "node:test";
import { validateRecord,publicContent,eventContract,demoIds,type CmsRow } from "../server/portfolioCms/contract.ts";
const row=(kind:CmsRow["kind"],record_id:string,data:Record<string,unknown>):CmsRow=>({kind,record_id,data,revision:1,updated_at:"2026-12-08T00:00:00Z"});
test("public CMS settings never disclose private fields and preserve active demo controls",()=>{assert.throws(()=>validateRecord("settings","global",{showBuiltInWork:true,secret:"x"}));const data=publicContent("settings",[row("settings","global",{showBuiltInWork:true}),row("demo",demoIds[0],{visible:false,displayOrder:30,featured:true})]) as any;assert.equal(data.demoControls[demoIds[0]].visible,false);assert.equal(data.showBuiltInWork,true);});
test("unapproved testimonials are not public",()=>{assert.deepEqual(publicContent("testimonials",[row("testimonials","draft",{clientName:"Test",quote:"This is a private draft testimonial.",approvedForPublication:false,published:true})]),[]);assert.throws(()=>validateRecord("testimonials","draft",{clientName:"Test",quote:"This is a private draft testimonial.",approvedForPublication:false,published:true}));});
test("analytics require consent and reject unknown metadata",()=>{const v={event:"portfolio_view",path:"/",metadata:{page:"home"},analyticsConsent:true};assert.ok(eventContract.safeParse(v).success);assert.equal(eventContract.safeParse({...v,analyticsConsent:false}).success,false);assert.equal(eventContract.safeParse({...v,metadata:{email:"qa@example.com"}}).success,false);});
test("testimonial publication requires written permission evidence and keeps it private",()=>{
 const base={clientName:"Approved client",quote:"The team made our service pages clearer and easier to use.",company:"Example Co",role:"Owner",published:true,approvedForPublication:true};
 assert.throws(()=>validateRecord("testimonials","approved-quote",base),/internal reference to written client permission/);
 const approved=validateRecord("testimonials","approved-quote",{...base,publicationEvidence:"Client approval email retained in project folder, 2026-12-20."});
 const output=publicContent("testimonials",[row("testimonials","approved-quote",approved)]) as Record<string,unknown>[];
 assert.equal(output.length,1);
 assert.equal(output[0].quote,base.quote);
 assert.equal("publicationEvidence" in output[0],false);
});
test("demo and settings identifiers are restricted",()=>{assert.throws(()=>validateRecord("demo","unknown",{visible:true,displayOrder:0,featured:false}));assert.throws(()=>validateRecord("settings","other",{showBuiltInWork:true}));});

test("client project publication requires internal permission evidence and never exposes it publicly",()=>{
 const base={title:"Approved client website",client:"Confidential client",industry:"Professional services",category:"Business website",classification:"Client Project",year:"2026",image:"https://example.com/approved-project.jpg",description:"A commissioned website with a verified project brief.",challenge:"The client needed a clearer service and enquiry journey.",solution:"A responsive WordPress website with agreed service and contact pages.",tags:[],published:true,approvedForPublication:true,results:[]};
 assert.throws(()=>validateRecord("portfolio","client-website",base),/internal reference to written publication permission/);
 const approved=validateRecord("portfolio","client-website",{...base,publicationEvidence:"Written approval email retained in client project folder, 2026-12-20."});
 const output=publicContent("portfolio",[row("portfolio","client-website",approved)]) as Record<string,unknown>[];
 assert.equal(output.length,1);
 assert.equal(output[0].classification,"Client Project");
 assert.equal("publicationEvidence" in output[0],false);
 assert.equal("client" in output[0],false);
});
