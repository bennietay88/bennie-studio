import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sprintDates,dayWindow,emptyEntry,verifiedNet,monthProgress,malaysiaDate} from "../src/lib/localSalesSprint.js";
import {loadSprintJournal,saveSprintJournal,sprintEntrySchema} from "../server/localSalesSprint.js";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";
test("sprint uses 90 inclusive MYT dates and correct midnight boundaries",()=>{
 assert.equal(sprintDates.length,90);assert.equal(sprintDates[0],"2026-12-15");assert.equal(sprintDates.at(-1),"2027-03-14");
 assert.deepEqual(dayWindow("2026-12-15"),{from:"2026-12-14T16:00:00.000Z",to:"2026-12-15T16:00:00.000Z"});
 assert.equal(malaysiaDate(new Date("2026-12-14T16:01:00Z")),"2026-12-15");
});
test("unverified financial amounts never count as net; complete evidence required",()=>{
 const e=emptyEntry("2026-12-15");assert.equal(verifiedNet(e),null);
 assert.equal(sprintEntrySchema.safeParse({...e,grossUsd:500}).success,false);
 const complete={...e,grossUsd:500,costUsd:80,evidence:"receipt ledger reference"};assert.equal(verifiedNet(complete),420);
 assert.deepEqual(monthProgress([e,complete],"2026-12"),{days:1,net:420});
});
test("local journal persists by owner and rejects duplicate daily records",()=>{
 const dir=mkdtempSync(join(tmpdir(),"sprint-"));const owner="12345678-1234-4234-8234-123456789abc",other="12345678-1234-4234-8234-123456789abd";
 try{const e=emptyEntry("2026-12-15");assert.equal(loadSprintJournal(dir,owner).entries.length,0);
 saveSprintJournal(dir,owner,{entries:[e],decOpeningNet:null,openingEvidence:""});assert.equal(loadSprintJournal(dir,owner).entries.length,1);assert.equal(loadSprintJournal(dir,other).entries.length,0);
 assert.throws(()=>saveSprintJournal(dir,owner,{entries:[e,e],decOpeningNet:null,openingEvidence:""}));}finally{rmSync(dir,{recursive:true,force:true});}
});
test("sprint routes are explicitly local and no hosted billing routes are enabled",()=>{
 for(const path of ["/api/local-workspace/tasks","/api/local-workspace/sprint/metrics","/api/local-workspace/sprint/journal"])assert.equal(localWorkspaceApiAllowed("GET",path),true);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-workspace/sprint/journal"),true);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-workspace/sprint/metrics"),false);
 assert.equal(localWorkspaceApiAllowed("POST","/api/stripe/webhook"),false);
});
