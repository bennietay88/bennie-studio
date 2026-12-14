import test from "node:test";
import assert from "node:assert/strict";
import {validateCommercialFixture} from "../scripts/commercial-fixture-guard.mjs";
const env={COMMERCIAL_E2E_BASE_URL:"https://studio-fixture.example.org",COMMERCIAL_E2E_SUPABASE_URL:"https://abcdefghijklmnopqrst.supabase.co",COMMERCIAL_E2E_ISOLATED_PROJECT_REF:"abcdefghijklmnopqrst",COMMERCIAL_E2E_CONFIRMED_ISOLATED:"true"};
test("commercial fixture accepts only explicit isolated HTTPS project",()=>{
 assert.deepEqual(validateCommercialFixture(env),{appOrigin:env.COMMERCIAL_E2E_BASE_URL,dbOrigin:env.COMMERCIAL_E2E_SUPABASE_URL});
 for(const patch of [{COMMERCIAL_E2E_ISOLATED_PROJECT_REF:"zzzzzzzzzzzzzzzzzzzz"},{COMMERCIAL_E2E_CONFIRMED_ISOLATED:"false"},{COMMERCIAL_E2E_SUPABASE_URL:"https://abcdefghijklmnopqrst.supabase.co/path"},{COMMERCIAL_E2E_BASE_URL:"http://studio-fixture.example.org"},{COMMERCIAL_E2E_BASE_URL:"https://app.bennietay.com",ALLOW_PRODUCTION_COMMERCIAL_E2E:"true"},{COMMERCIAL_E2E_BASE_URL:"https://bennietay-studio-theta.vercel.app"},{COMMERCIAL_E2E_BASE_URL:"https://bennietay-studio-git-main-bennie7.vercel.app"},{COMMERCIAL_E2E_SUPABASE_URL:"https://fxwjwnnqaczdhschqgef.supabase.co",COMMERCIAL_E2E_ISOLATED_PROJECT_REF:"fxwjwnnqaczdhschqgef"},{VERCEL_ENV:"production"}]) assert.throws(()=>validateCommercialFixture({...env,...patch}));
});
