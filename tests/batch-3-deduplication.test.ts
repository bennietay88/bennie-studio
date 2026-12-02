import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sortSupportTickets, loadSupportMessages } from "../src/lib/supportTicketUtils.ts";
import { isAdministrativeBusinessVisible } from "../src/lib/administrativeBusinessVisibility.ts";
test("support ticket sorting retains order rules without mutating input",()=>{
 const a={id:"a",created_at:"2026-11-01",priority:"high" as const};
 const b={id:"b",created_at:"2026-11-02",priority:"low" as const};
 const rows=[a,b];
 assert.deepEqual(sortSupportTickets(rows,"date","desc"),[b,a]);
 assert.deepEqual(sortSupportTickets(rows,"priority","asc"),[b,a]);
 assert.deepEqual(sortSupportTickets(rows,"priority","desc"),[a,b]);
 assert.deepEqual(rows,[a,b]);
});
test("support message query remains ticket scoped and uses the supplied client",async()=>{
 const calls:any[]=[];const row={id:"m",ticket_id:"t",sender_id:"u",content:"test",created_at:"2026-11-01"};
 const q={select:(v:string)=>{calls.push(["select",v]);return q;},eq:(k:string,v:string)=>{calls.push(["eq",k,v]);return q;},order:async(k:string,v:any)=>{calls.push(["order",k,v]);return {data:[row],error:null};}};
 const db={from:(name:string)=>{calls.push(["from",name]);return q;}};
 let result:any;
 await loadSupportMessages(db as any,"t",rows=>{result=rows;});
 assert.deepEqual(calls,[["from","support_messages"],["select","*"],["eq","ticket_id","t"],["order","created_at",{ascending:true}]]);
 assert.deepEqual(result,[row]);
});
test("administrative filters hide only the existing preview and unactivated checkout cases",()=>{
 assert.equal(isAdministrativeBusinessVisible({admin_notes:"Shareable public preview generated"}),false);
 assert.equal(isAdministrativeBusinessVisible({admin_notes:"private prospect preview generated"}),false);
 assert.equal(isAdministrativeBusinessVisible({subscription_status:"incomplete",admin_notes:"created from public pricing checkout"}),false);
 assert.equal(isAdministrativeBusinessVisible({subscription_status:"incomplete",owner_id:"owner",admin_notes:"created from public pricing checkout"}),true);
 assert.equal(isAdministrativeBusinessVisible({subscription_status:"active"}),true);
});
test("both editor recovery controls call the same manual framework handler",()=>{
 const editor=readFileSync("src/components/WebsiteEditor.tsx","utf8");
 assert.equal((editor.match(/toast\.success\("Manual framework initialized\."\)/g)||[]).length,1);
 assert.equal((editor.match(/onClick=\{handleManualFrameworkCreation\}/g)||[]).length,2);
});
