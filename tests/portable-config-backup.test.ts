import test from "node:test";
import assert from "node:assert/strict";
import {sealConfig,openConfig,validateBackupEntries} from "../server/portableConfigBackup.js";
const phrase="test passphrase at least twenty characters";
const entries=[{kind:"setting" as const,key:"SALES_REPLY_TO",value:"test@example.invalid"},{kind:"ai" as const,key:"OPENAI_API_KEY",value:"fake-provider-value-123"}];
test("portable backup encrypts allowlisted configuration and rejects a wrong passphrase or tampering",async()=>{
  const e=await sealConfig(entries,phrase);
  assert.equal(JSON.stringify(e).includes("fake-provider-value-123"),false);
  assert.deepEqual(await openConfig(e,phrase),entries);
  await assert.rejects(openConfig(e,"different test passphrase long enough"));
  const tag=Buffer.from(e.tag,"base64");tag[0]^=1;
  await assert.rejects(openConfig({...e,tag:tag.toString("base64")},phrase));
});
test("portable backup rejects duplicate and bootstrap keys",()=>{
  assert.throws(()=>validateBackupEntries([entries[0],entries[0]]));
  assert.throws(()=>validateBackupEntries([{kind:"ai",key:"SUPABASE_SERVICE_ROLE_KEY",value:"fake-value-123456"}]));
});
