// Read-only verification against an isolated staging Supabase and app.
// A positive control is required for each tenant; a missing record is not a pass.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
const names=["STAGING_APP_URL","STAGING_SUPABASE_URL","STAGING_SUPABASE_ANON_KEY","STAGING_TENANT_A_EMAIL","STAGING_TENANT_A_PASSWORD","STAGING_TENANT_A_LEAD_ID","STAGING_TENANT_B_EMAIL","STAGING_TENANT_B_PASSWORD","STAGING_TENANT_B_LEAD_ID"];
for(const name of names) if(!process.env[name]) throw Error("Missing isolated fixture variable: "+name);
const app=new URL(process.env.STAGING_APP_URL), db=new URL(process.env.STAGING_SUPABASE_URL);
if(app.protocol!=="https:" || db.protocol!=="https:" || app.username || app.password || db.username || db.password || app.hostname==="bennietay.com" || app.hostname.endsWith(".bennietay.com") || db.hostname==="fxwjwnnqaczdhschqgef.supabase.co") throw Error("Refusing production or non-HTTPS target");
if(!db.hostname.endsWith(".supabase.co")) throw Error("Expected separate hosted staging project");
const idPattern=/^[0-9a-f-]{36}$/i;
async function fixture(label){
 const email=process.env["STAGING_TENANT_"+label+"_EMAIL"],password=process.env["STAGING_TENANT_"+label+"_PASSWORD"],lead=process.env["STAGING_TENANT_"+label+"_LEAD_ID"];
 if(!idPattern.test(lead))throw Error("Invalid controlled lead ID");
 const client=createClient(db.origin,process.env.STAGING_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await client.auth.signInWithPassword({email,password});
 assert.ok(!error&&data.session&&data.user,"Fixture sign-in failed");
 const profile=await client.from("profiles").select("id,role,business_id,status").eq("id",data.user.id).single();
 assert.ok(!profile.error&&profile.data?.status==="active"&&["client","business_admin"].includes(profile.data.role)&&profile.data.business_id,"Expected active customer fixture");
 return {client,token:data.session.access_token,business:profile.data.business_id,user:data.user.id,lead};
}
async function dashboard(business,token,status){
 const r=await fetch(new URL("/api/dashboard/summary/"+business,app.origin),{headers:{Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{})},redirect:"manual",signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,status,"Dashboard boundary mismatch");
 assert.ok(r.headers.get("content-type")?.includes("application/json"),"Expected JSON");
 await r.body?.cancel();
}
const a=await fixture("A"),b=await fixture("B");
assert.notEqual(a.user,b.user);assert.notEqual(a.business,b.business);assert.notEqual(a.lead,b.lead);
for(const [own,other] of [[a,b],[b,a]]){
 await dashboard(own.business,own.token,200);await dashboard(other.business,own.token,403);await dashboard(own.business,null,401);
 const positive=await own.client.from("leads").select("id,business_id").eq("id",own.lead).single();
 assert.ok(!positive.error&&positive.data?.business_id===own.business,"Owned lead positive control failed");
 const negative=await own.client.from("leads").select("id").eq("id",other.lead);
 assert.ok(!negative.error&&negative.data?.length===0,"Cross-tenant RLS read was not empty");
}
console.log("Two independent tenant fixtures passed dashboard and lead RLS read checks.");
