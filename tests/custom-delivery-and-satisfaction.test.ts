import {projectOffers} from "../src/lib/customProjectOffers";
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createBespokeProjectAgreement,parseCustomProjectAgreement,customProjectAgreementForProposal,customAgreementSignatureFields} from "../src/lib/customProjectAgreement";
import {quoteSignature,approvedPilot} from "../server/commercialProposal";
import {parseWordPressArtifact} from "../src/lib/wordpressDelivery";
import {approvedWordPressZip,provisionApprovedWordPress,resolveNativeWordPressRecoveryKey} from "../server/nativeWordPressProvisioning";
import {parseSatisfaction,canRateTicket,canRateNativeProject} from "../server/customerSatisfactionRoutes";
import {isPublicIpv4,assertPublicHttpsTarget} from "../server/wordpressHttp";

test("custom scope has individual pricing with no fixed-scope discount or entitlement",()=>{
 const a=createBespokeProjectAgreement("12500.01","deposit")!;
 assert.equal(a.packageId,"bespoke");assert.equal(a.initialPaymentAmount,625001);assert.equal(a.balanceDue,625000);
 assert.equal(createBespokeProjectAgreement("12500","full")?.totalPayable,1250000);
 assert.equal(createBespokeProjectAgreement("12500","full")?.discountAmount,0);
 for(const invalid of ["0","-1","1.001","1e4","100001","NaN"])assert.equal(createBespokeProjectAgreement(invalid,"full"),null);
 const row:any={id:"fixture",lead_id:"lead",business_id:null,title:"Custom",package_name:"Custom Website Project",value:0,amount:0,setup_fee:a.totalPayable/100,expires_at:"2099-01-01",valid_until:"2099-01-01",scope:["Bespoke integrations"],outcome:"Approved scope",config:{market:"MY",pilotId:"custom-wordpress",currency:"MYR",billing:"one_time",commitmentMonths:0,scopeNotes:"Agreed bespoke integrations",approvalState:"approved",customProjectAgreement:a}};
 assert.ok(customProjectAgreementForProposal(row,true));
 row.config.approvalSignature=quoteSignature(row,"fixture");
 assert.equal(approvedPilot(row,"fixture"),true);
 const changed={...row,config:{...row.config,customProjectAgreement:createBespokeProjectAgreement("15000","deposit")}};
 assert.equal(approvedPilot(changed,"fixture"),false);
 assert.equal(parseCustomProjectAgreement({...a,discountAmount:1}),null);
 assert.equal(customAgreementSignatureFields(a)?.[2],"bespoke");
});
test("satisfaction requires actual eligible source and integer ratings",()=>{
 assert.deepEqual(parseSatisfaction({rating:5,feedback:" Great "}),{rating:5,feedback:"Great"});
 for(const rating of [0,6,2.5,"5",null])assert.equal(parseSatisfaction({rating}),null);
 assert.equal(parseSatisfaction({rating:4,feedback:"x".repeat(1001)}),null);
 assert.equal(canRateTicket({user_id:"a",status:"resolved"},"a"),true);
 assert.equal(canRateTicket({user_id:"a",status:"resolved"},"b"),false);
 assert.equal(canRateTicket({user_id:"a",status:"open"},"a"),false);
 assert.equal(canRateNativeProject(null,"secret","a@example.invalid"),false);
});
test("destination and artifact validation rejects local hosts, traversal and altered ZIP",()=>{
 const bytes=Buffer.alloc(30);bytes.writeUInt32LE(0x04034b50);
 const artifact={siteUrl:"https://www.example.com",themeSlug:"sitefoundry-fixture",sha256:createHash("sha256").update(bytes).digest("hex")};
 assert.deepEqual(parseWordPressArtifact(artifact),{...artifact,builderMode:"gutenberg"});
 assert.equal(parseWordPressArtifact({...artifact,themeSlug:"../theme"}),null);
 assert.equal(parseWordPressArtifact({...artifact,siteUrl:"https://www.example.com/path"}),null);
 assert.equal(parseWordPressArtifact({...artifact,siteUrl:"https://a:b@www.example.com"}),null);
 assert.throws(()=>assertPublicHttpsTarget(new URL("https://127.0.0.1")),/public HTTPS/);
 for(const ip of ["127.0.0.1","10.0.0.1","169.254.169.254","192.168.1.1","100.64.0.1","203.0.113.1","::1"])assert.equal(isPublicIpv4(ip),false);
 assert.equal(isPublicIpv4("8.8.8.8"),true);
 assert.deepEqual(approvedWordPressZip(artifact,bytes.toString("base64")),bytes);
 assert.throws(()=>approvedWordPressZip(artifact,Buffer.from("changed").toString("base64")),/WP_ARCHIVE_NOT_APPROVED/);
});
function wpFixture(seedFails=false){
 const bytes=Buffer.alloc(30);bytes.writeUInt32LE(0x04034b50);
 const artifact={siteUrl:"https://www.example.com",themeSlug:"sitefoundry-fixture",sha256:createHash("sha256").update(bytes).digest("hex")};
 let stored:any=null,approvalChecks=0,installed=false,installCalls=0;
 const db={from(table:string){assert.equal(table,"native_wordpress_deployments");return {async insert(row:any){if(stored)return {error:{code:"23505"}};stored={...row};return {error:null}},update(payload:any){const q={eq(){return q},select(){return q},async maybeSingle(){if(stored?.status!=="running")return {data:null,error:null};stored={...stored,...payload};return {data:{proposal_id:"p"},error:null}}};return q}}}};
 const request=async(url:string,init?:RequestInit)=>{
  const p=new URL(url).pathname;
  if(p==="/")return new Response("<html>Home</html>",{headers:{"Content-Type":"text/html"}});
  const json=(o:any)=>new Response(JSON.stringify(o),{headers:{"Content-Type":"application/json"}});
  if(p.endsWith("/health"))return json({ok:true,siteUrl:artifact.siteUrl,connectorVersion:"1.4.0",activeTheme:installed?artifact.themeSlug:"twentytwentyfive",projectId:installed?"p":""});
  if(p.endsWith("/users/me"))return json({id:1,capabilities:{manage_options:true,install_themes:true,switch_themes:true,edit_pages:true}});
  if(p.endsWith("/backup"))return json({ok:true,ticket:"fixture-ticket",snapshot:{schema:1,projectId:"p",theme:"twentytwentyfive",pages:[]}});
  if(p.endsWith("/provision")){installCalls++;assert.ok(stored.recovery_encrypted);assert.equal(JSON.parse(String(init?.body)).backupTicket,"fixture-ticket");installed=true;return json({ok:true,activeTheme:artifact.themeSlug,themeSlug:artifact.themeSlug});}
  if(p.endsWith("/seed"))return json({ok:!seedFails,activeTheme:artifact.themeSlug,homePageId:seedFails?0:12});
  throw Error("Unexpected request");
 };
 const run=()=>provisionApprovedWordPress({db,proposalId:"p",reviewAt:"review",artifact,assertApproved:async()=>{approvalChecks++},request,encryptionKey:Buffer.alloc(32,1).toString("base64")},{confirm:true,isolated:true,username:"fixture-user",applicationPassword:"fixture-password",themeZipBase64:bytes.toString("base64")});
 return {run,get stored(){return stored},get approvalChecks(){return approvalChecks},get installCalls(){return installCalls}};
}
test("WordPress provisioning saves encrypted recovery before installing, then seeds and verifies",async()=>{
 const f=wpFixture();const result=await f.run();
 assert.equal(result.status,"verified");assert.equal(f.stored.status,"verified");assert.equal(f.approvalChecks,3);
 assert.ok(f.stored.recovery_sha256);assert.ok(!JSON.stringify(f.stored).includes("fixture-password"));
 await assert.rejects(f.run(),/WP_DESTINATION_ALREADY_RESERVED/);assert.equal(f.installCalls,1);
});
test("uncertain remote state holds the destination rather than replaying writes",async()=>{
 const f=wpFixture(true);await assert.rejects(f.run(),/WP_INSPECTION_REQUIRED/);
 assert.equal(f.stored.status,"review_required");
 await assert.rejects(f.run(),/WP_DESTINATION_ALREADY_RESERVED/);assert.equal(f.installCalls,1);
});

test("preserved custom offer starting budgets are individually quotable and not fixed checkout contracts",()=>{
 assert.deepEqual(Object.values(projectOffers).map(p=>[p.id,p.price]),[["brand",3800],["growth",5800],["online-store",7800]]);
 for(const p of Object.values(projectOffers)){
  const a=createBespokeProjectAgreement(String(p.price),"deposit",p.id)!;
  assert.equal(a.packageId,p.id);assert.equal(a.initialPaymentAmount,p.price*50);assert.equal(a.balanceDue,p.price*50);
  assert.equal(createBespokeProjectAgreement(String(p.price+1000),"full",p.id)?.totalPayable,(p.price+1000)*100);
  assert.equal(parseCustomProjectAgreement(a)?.packageId,p.id);
 }
});

test("recovery resolver uses production vault only and never silently replaces an invalid configured key",async()=>{
 const key=Buffer.alloc(32,7).toString("base64");let calls=0;
 const db={rpc:async(name:string)=>{assert.equal(name,"get_native_wordpress_recovery_key");calls++;return {data:key,error:null}}};
 assert.equal(await resolveNativeWordPressRecoveryKey(db,{VERCEL_ENV:"preview"}),undefined);
 assert.equal(calls,0);
 assert.equal(await resolveNativeWordPressRecoveryKey(db,{VERCEL_ENV:"production",WORDPRESS_RECOVERY_ENCRYPTION_KEY:"bad"}),undefined);
 assert.equal(calls,0);
 assert.equal(await resolveNativeWordPressRecoveryKey(db,{VERCEL_ENV:"production"}),key);
 assert.equal(calls,1);
 assert.equal(await resolveNativeWordPressRecoveryKey(db,{VERCEL_ENV:"production",WORDPRESS_RECOVERY_ENCRYPTION_KEY:Buffer.alloc(32,8).toString("base64")}),Buffer.alloc(32,8).toString("base64"));
 assert.equal(calls,1);
});

test("each current named custom offer passes exact quote approval validation and rejects mismatched names or amounts",()=>{
 for(const p of Object.values(projectOffers))for(const plan of ["full","deposit"] as const){
  for(const price of [p.price,p.price+325.5]){
   const agreement=createBespokeProjectAgreement(String(price),plan,p.id)!;
   const row:any={id:"fixture",lead_id:"lead",business_id:null,title:p.name,package_name:p.name,value:0,amount:0,setup_fee:price,expires_at:"2099-01-01",valid_until:"2099-01-01",scope:["Agreed scope"],config:{market:"MY",pilotId:"custom-wordpress",currency:"MYR",billing:"one_time",commitmentMonths:0,scopeNotes:"Agreed scope",approvalState:"approved",customProjectAgreement:agreement}};
   assert.deepEqual(customProjectAgreementForProposal(row,true),agreement);
   row.config.approvalSignature=quoteSignature(row,"fixture");assert.equal(approvedPilot(row,"fixture"),true);
   assert.equal(customProjectAgreementForProposal({...row,package_name:"Unrelated package"},true),null);
   assert.equal(customProjectAgreementForProposal({...row,setup_fee:price+1},true),null);
  }
 }
});
