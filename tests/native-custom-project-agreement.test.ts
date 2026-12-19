import assert from "node:assert/strict";
import {test} from "node:test";
import {createCustomProjectAgreement,parseCustomProjectAgreement,customProjectAgreementForProposal,customProjectStageAmount} from "../src/lib/customProjectAgreement";
test("custom site quote currency supports USD and Malaysia MYR while preserving the signed amount",()=>{
 const usd=createCustomProjectAgreement("landing","deposit","USD")!;
 const myr=createCustomProjectAgreement("landing","deposit","MYR")!;
 assert.equal(usd.currency,"USD");assert.equal(usd.totalPayable,19900);
 assert.equal(myr.currency,"MYR");assert.equal(myr.totalPayable,80000);
 assert.equal(parseCustomProjectAgreement(usd)?.currency,"USD");
});
import {quoteSignature,approvedPilot,proposalCanShare,proposalCharge,proposalPaymentMatches} from "../server/commercialProposal";
const secret="fixture-only-secret";
const rowFor=(plan:"deposit"|"full"="deposit")=>{
 const agreement=createCustomProjectAgreement("corporate",plan)!;
 return {id:"proposal-fixture",lead_id:"lead-fixture",business_id:null,title:"Business Website",package_name:"Business Website",value:0,amount:0,setup_fee:agreement.totalPayable/100,expires_at:"2099-12-31",valid_until:"2099-12-31",scope:["Five pages"],outcome:"Website delivery",status:"Sent",config:{market:"MY",currency:"MYR",billing:"one_time",commitmentMonths:0,pilotId:"custom-wordpress",scopeNotes:"Confirmed written scope",approvalState:"approved",approvalSignature:"",customProjectAgreement:agreement}};
};
test("signed MYR draft validates against current catalogue and preserves exact minor-unit amounts",()=>{
 const row=rowFor();
 assert.ok(customProjectAgreementForProposal(row,true));
 assert.equal(row.config.customProjectAgreement.initialPaymentAmount,75000);
 assert.equal(row.config.customProjectAgreement.balanceDue,75000);
 assert.equal(rowFor("full").setup_fee,1425);
 row.config.approvalSignature=quoteSignature(row,secret);
 assert.equal(approvedPilot(row,secret),true);
 assert.equal(proposalCanShare(row,secret),true);
 assert.equal(proposalCharge(row),null);
 assert.equal(proposalPaymentMatches(row,{status:"complete",payment_status:"paid",currency:"myr",amount_total:75000,mode:"payment",metadata:{proposalId:row.id}}),false);
});
test("signed agreement fails closed on modified scope, schedule, market, price or recipient",()=>{
 const row=rowFor();
 row.config.approvalSignature=quoteSignature(row,secret);
 const mutations=[{...row,lead_id:"other-lead"},{...row,setup_fee:1},{...row,scope:["changed"]},{...row,config:{...row.config,market:"SG"}},{...row,config:{...row.config,customProjectAgreement:{...row.config.customProjectAgreement,initialPaymentAmount:1}}}];
 for(const item of mutations) assert.equal(approvedPilot(item,secret),false);
 const changed={...row,config:{...row.config,customProjectAgreement:{...row.config.customProjectAgreement,paymentPlan:"full",initialPaymentAmount:150000,balanceDue:0}}};
 assert.equal(approvedPilot(changed,secret),false);
});
test("approval rejects forged catalogue prices, malformed amounts and unknown packages",()=>{
 const row=rowFor();
 const forged={...row,setup_fee:2,config:{...row.config,customProjectAgreement:{...row.config.customProjectAgreement,baseAmount:200,initialPaymentAmount:100,balanceDue:100,totalPayable:200}}};
 assert.ok(customProjectAgreementForProposal(forged));
 assert.equal(customProjectAgreementForProposal(forged,true),null);
 assert.equal(parseCustomProjectAgreement({...row.config.customProjectAgreement,totalPayable:NaN}),null);
 assert.equal(createCustomProjectAgreement("bad","deposit"),null);
 assert.equal(createCustomProjectAgreement("landing","bad"),null);
});
test("balance is only eligible after initial payment and customer approval; full payment has no balance",()=>{
 const a=rowFor().config.customProjectAgreement;
 const pending={initialVerified:false,customerApproved:false,balanceVerified:false};
 assert.equal(customProjectStageAmount(a,"initial",pending),75000);
 assert.equal(customProjectStageAmount(a,"balance",pending),null);
 assert.equal(customProjectStageAmount(a,"balance",{...pending,initialVerified:true}),null);
 assert.equal(customProjectStageAmount(a,"balance",{...pending,initialVerified:true,customerApproved:true}),75000);
 assert.equal(customProjectStageAmount(a,"balance",{...pending,initialVerified:true,customerApproved:true,balanceVerified:true}),null);
 assert.equal(customProjectStageAmount(rowFor("full").config.customProjectAgreement,"balance",{...pending,initialVerified:true,customerApproved:true}),null);
});
