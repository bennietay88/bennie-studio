import test from "node:test";
import assert from "node:assert/strict";
import {buildTemplateCommercialPerformance} from "../src/lib/templateCommercialPerformance.js";
import {deterministicVariant} from "../src/lib/outreachCompletion.js";
const message={id:"m1",prospect_id:"p1",direction:"outbound",channel:"email",sent_at:"2026-12-01T10:00:00Z",provider_accepted_at:"2026-12-01T10:00:00Z",campaign_id:"campaign-a",provider_payload:{directSend:true,templateFamily:"intro",templateRevision:"a".repeat(16)}};
const payment={id:"e1",source_event_key:"stripe:invoice:fixture",prospect_id:"p1",business_id:"b1",event_type:"payment_verified",provider_verified:true,verification_source:"stripe",occurred_at:"2026-12-10T10:00:00Z",amount:500,currency:"USD"};
const data={prospects:[{id:"p1",converted_business_id:"b1"}],messages:[message],tasks:[],leads:[],bookings:[],proposals:[],businesses:[],attribution:[payment],experiments:[],assignments:[],costs:[{campaign_id:"campaign-a",currency:"USD",amount:50,evidence_url:"https://example.invalid/receipt"}]};
test("three-arm deterministic assignment preserves two-arm compatibility",()=>{
 const assignments=Array.from({length:60},(_,i)=>deterministicVariant("experiment","prospect-"+i,3));
 assert.deepEqual(new Set(assignments),new Set(["A","B","C"]));
 assert.equal(deterministicVariant("experiment","prospect-2",3),assignments[2]);
 assert.ok(["A","B"].includes(deterministicVariant("experiment","prospect-2")));
});
test("verified unique business payment is attributed once and recorded CAC never includes duplicate payment",()=>{
 const result=buildTemplateCommercialPerformance({...data,attribution:[payment,{...payment,id:"duplicate"}]},[message]);
 assert.equal(result.rows[0].paidCustomers,1);assert.deepEqual(result.rows[0].verifiedRevenueByCurrency,{USD:500});
 assert.deepEqual(result.rows[0].recordedCacByCurrency,{USD:50});assert.equal(result.duplicateEvents,1);
});
test("unverified or ambiguous payment never appears as collected revenue",()=>{
 const another={...message,id:"m2",provider_payload:{...message.provider_payload,templateRevision:"b".repeat(16)}};
 const result=buildTemplateCommercialPerformance({...data,messages:[message,another],attribution:[payment,{...payment,source_event_key:"unverified",provider_verified:false}]},[message,another]);
 assert.equal(result.rows.reduce((n,r)=>n+r.paidCustomers,0),0);assert.equal(result.unattributedPayments,1);
});
test("shared or filtered costs cannot be ranked as comparable CAC",()=>{
 const another={...message,id:"m2",prospect_id:"p2",provider_payload:{...message.provider_payload,templateRevision:"b".repeat(16)}};
 assert.deepEqual(buildTemplateCommercialPerformance({...data,messages:[message,another]},[message,another]).rows[0].recordedCacByCurrency,{});
 assert.deepEqual(buildTemplateCommercialPerformance(data,[message],{country:"GB"}).rows[0].recordedCacByCurrency,{});
});
