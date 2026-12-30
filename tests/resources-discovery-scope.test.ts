import assert from "node:assert/strict";
import test from "node:test";
import {mergeCandidates,dueWatches,discoveryHealth} from "../src/lib/localRevenueOS.mjs";
import {assertWorkspaceMutation} from "../src/lib/localBusinessWorkspace.mjs";

const watch=(stream)=>({id:stream,kind:"watch",stream,enabled:true,provider:"hn",query:"Etsy demand",title:"Etsy demand",day:"2026-12-30",notes:"",source:""});
const run=(stream,at)=>({stream,provider:"hn",query:"Etsy demand",at,count:4,error:""});

test("candidate identity and status are isolated by business stream",()=>{
 const old=[{key:"hn:123",stream:"Bennie Studio",status:"dismissed",demandId:"",day:"2026-12-30"}];
 const incoming=[{key:"hn:123",stream:"Bennie Resources",status:"unverified",demandId:"",day:"2026-12-30"}];
 const merged=mergeCandidates(old,incoming);
 assert.equal(merged.length,2);
 assert.equal(merged.find(x=>x.stream==="Bennie Studio")?.status,"dismissed");
 assert.equal(merged.find(x=>x.stream==="Bennie Resources")?.status,"unverified");
});

test("watch cooldown uses only runs belonging to the same business",()=>{
 const now=Date.parse("2026-12-30T12:00:00.000Z");
 const due=dueWatches([watch("Bennie Studio"),watch("Bennie Resources")],[run("Bennie Studio","2026-12-30T11:00:00.000Z")],now);
 assert.deepEqual(due.map(x=>x.stream),["Bennie Resources"]);
});

test("watch health does not borrow another business' scan result",()=>{
 const now=Date.parse("2026-12-30T12:00:00.000Z");
 const health=discoveryHealth([watch("Bennie Resources")],[run("Bennie Studio","2026-12-30T11:00:00.000Z")],now);
 assert.equal(health.length,1);
 assert.equal(health[0].state,"not scanned");
});

test("Resources-scoped record editing accepts a saved research watch",()=>{
 const record={id:"watch-1",kind:"watch",stream:"Bennie Resources",title:"Etsy demand",day:"2026-12-30",notes:"",source:"",query:"Etsy demand",provider:"hn",enabled:true};
 assert.doesNotThrow(()=>assertWorkspaceMutation({revision:0,rows:[]},{kind:"upsert",record},"resources"));
});
