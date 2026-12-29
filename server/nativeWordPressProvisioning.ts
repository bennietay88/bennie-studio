import {createHash,createCipheriv,randomBytes} from "node:crypto";
import {wordpressHttp,assertPublicHttpsTarget} from "./wordpressHttp.js";
import {parseWordPressArtifact,MAX_WORDPRESS_THEME_BYTES,type WordPressArtifact} from "../src/lib/wordpressDelivery.js";

type Dependencies={db:any;proposalId:string;reviewAt:string;artifact:WordPressArtifact;assertApproved:()=>Promise<void>;request?:typeof wordpressHttp;encryptionKey?:string};
const fail=(code:string):never=>{throw Error(code)};
export function approvedWordPressZip(artifact:WordPressArtifact,encoded:unknown){
 if(typeof encoded!=="string"||encoded.length>Math.ceil(MAX_WORDPRESS_THEME_BYTES/3)*4||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))return fail("WP_ARCHIVE_INVALID");
 const bytes=Buffer.from(encoded,"base64");
 if(bytes.length<22||bytes.length>MAX_WORDPRESS_THEME_BYTES||bytes.readUInt32LE(0)!==0x04034b50||createHash("sha256").update(bytes).digest("hex")!==artifact.sha256)return fail("WP_ARCHIVE_NOT_APPROVED");
 return bytes;
}
function encryptSnapshot(snapshot:any,key:string){
 const secret=Buffer.from(key,"base64");
 if(secret.length!==32)return fail("WP_RECOVERY_KEY_REQUIRED");
 const raw=JSON.stringify(snapshot);
 if(Buffer.byteLength(raw)>5*1024*1024)return fail("WP_RECOVERY_TOO_LARGE");
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",secret,iv);
 const encrypted=Buffer.concat([cipher.update(raw,"utf8"),cipher.final()]);
 return {recovery_encrypted:["v1",iv.toString("base64"),cipher.getAuthTag().toString("base64"),encrypted.toString("base64")].join("."),recovery_sha256:createHash("sha256").update(raw).digest("hex")};
}
/** Existing deployment keys take precedence; Vault is a stable production-only
 * fallback. Never expose or log the result. Preview cannot borrow production key. */
export async function resolveNativeWordPressRecoveryKey(db:any,env:NodeJS.ProcessEnv=process.env):Promise<string|undefined>{
 const fallback=env.WORDPRESS_RECOVERY_ENCRYPTION_KEY?.trim();
 if(fallback)return /^[A-Za-z0-9+/]{43}=$/.test(fallback)&&Buffer.from(fallback,"base64").length===32?fallback:undefined;
 if(env.VERCEL_ENV!=="production")return undefined;
 try{const {data,error}=await db.rpc("get_native_wordpress_recovery_key");if(!error&&typeof data==="string"&&/^[A-Za-z0-9+/]{43}=$/.test(data)&&Buffer.from(data,"base64").length===32)return data;}catch{}
 return undefined;
}
export async function provisionApprovedWordPress(d:Dependencies,input:any){
 const artifact=parseWordPressArtifact(d.artifact);
 if(!artifact||input?.confirm!==true||input?.isolated!==true||typeof input.username!=="string"||typeof input.applicationPassword!=="string"||!input.username.trim()||!input.applicationPassword.trim()||input.username.length>200||input.applicationPassword.length>200||input.username.includes(":"))return fail("WP_DESTINATION_CONFIRMATION_REQUIRED");
 const host=assertPublicHttpsTarget(new URL(artifact.siteUrl));
 approvedWordPressZip(artifact,input.themeZipBase64);
 const key=d.encryptionKey||await resolveNativeWordPressRecoveryKey(d.db)||"";
 if(Buffer.from(key,"base64").length!==32)return fail("WP_RECOVERY_KEY_REQUIRED");
 const request=d.request||wordpressHttp;
 const auth="Basic "+Buffer.from(input.username.trim()+":"+input.applicationPassword.trim()).toString("base64");
 const call=async(path:string,body?:Record<string,any>)=>{
  const r=await request(artifact.siteUrl+"/wp-json/"+path,{method:body?"POST":"GET",headers:{Authorization:auth,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(body?25000:10000)});
  const result=await r.json().catch(()=>null);
  if(!r.ok||!result||typeof result!=="object"){const remoteCode=typeof result?.code==="string"?result.code.replace(/[^a-z0-9_-]/gi,"").slice(0,48):"unknown";const diagnostic=typeof result?.data?.diagnostic==="string"?result.data.diagnostic.replace(/[^a-z0-9_-]/gi,"").slice(0,64):"";return fail("WP_REMOTE_REQUEST_FAILED_"+remoteCode+(diagnostic?"_"+diagnostic:""));}
  return result as any;
 };
 await d.assertApproved();
 const [health,user]=await Promise.all([call("sitefoundry/v1/health"),call("wp/v2/users/me?context=edit")]);
 const version=String(health.connectorVersion||"").split(".").map(Number);
 if(health.ok!==true||!((version[0]===1&&version[1]>=4)||version[0]>1)||new URL(health.siteUrl).origin!==artifact.siteUrl||health.projectId&&health.projectId!==d.proposalId||!user.id||!user.capabilities?.manage_options||!user.capabilities?.install_themes||!user.capabilities?.switch_themes||!user.capabilities?.edit_pages)return fail("WP_PREFLIGHT_FAILED");
 if(artifact.builderMode==="elementor_pro"){
  if(!((version[0]===1&&version[1]>=5)||version[0]>1))return fail("WP_ELEMENTOR_CONNECTOR_UPDATE_REQUIRED");
  const builder=await call("sitefoundry/v1/builder");
  if(builder.ok!==true||builder.elementorCoreActive!==true||builder.elementorProActive!==true)return fail("WP_ELEMENTOR_DEPENDENCIES_MISSING");
 }
 // Unique hostname + project reservation prevents competing installations.
 const {error:claimError}=await d.db.from("native_wordpress_deployments").insert({proposal_id:d.proposalId,hostname:host,site_url:artifact.siteUrl,theme_slug:artifact.themeSlug,artifact_sha256:artifact.sha256,review_at:d.reviewAt,status:"running"});
 if(claimError)return fail("WP_DESTINATION_ALREADY_RESERVED");
 const update=async(payload:any)=>{
  const {data,error}=await d.db.from("native_wordpress_deployments").update({...payload,updated_at:new Date().toISOString()}).eq("proposal_id",d.proposalId).eq("status","running").select("proposal_id").maybeSingle();
  if(error||!data)return fail("WP_DEPLOYMENT_STATE_UNCERTAIN");
 };
 try{
  const backup=await call("sitefoundry/v1/backup",{projectId:d.proposalId});
  if(backup.ok!==true||typeof backup.ticket!=="string"||backup.snapshot?.schema!==1||backup.snapshot?.projectId!==d.proposalId||typeof backup.snapshot.theme!=="string")return fail("WP_BACKUP_INVALID");
  await update(encryptSnapshot(backup.snapshot,key));
  await d.assertApproved();
  const installed=await call("sitefoundry/v1/provision",{projectId:d.proposalId,themeSlug:artifact.themeSlug,themeFilename:artifact.themeSlug+".zip",themeZipBase64:input.themeZipBase64,backupTicket:backup.ticket});
  if(installed.ok!==true||installed.activeTheme!==artifact.themeSlug||installed.themeSlug!==artifact.themeSlug)return fail("WP_INSTALL_UNVERIFIED");
  const seeded=await call("sitefoundry/v1/seed",{themeSlug:artifact.themeSlug});
  if(seeded.ok!==true||seeded.activeTheme!==artifact.themeSlug||!Number.isSafeInteger(seeded.homePageId)||seeded.homePageId<=0)return fail("WP_SEED_UNVERIFIED");
  const seededBuilder=seeded.builder;
  if(artifact.builderMode==="elementor_pro"){
   const seededPageCount=Number(seededBuilder?.elementorPagesSeeded);
   if(seededBuilder?.mode!=="elementor_pro"||seededBuilder.elementorCoreActive!==true||seededBuilder.elementorProActive!==true||!Number.isSafeInteger(seededPageCount)||seededPageCount<1||(artifact.pageCount!==undefined&&seededPageCount!==artifact.pageCount))return fail("WP_ELEMENTOR_VERIFICATION_FAILED");
  }else if(seededBuilder&&seededBuilder.mode!=="gutenberg")return fail("WP_BUILDER_MODE_MISMATCH");
  const [after,home]=await Promise.all([call("sitefoundry/v1/health"),request(artifact.siteUrl+"/",{signal:AbortSignal.timeout(10000),redirect:"error"})]);
  if(after.ok!==true||after.projectId!==d.proposalId||after.activeTheme!==artifact.themeSlug||!home.ok||!String(home.headers.get("content-type")).includes("text/html"))return fail("WP_LAUNCH_UNVERIFIED");
  if(artifact.builderMode==="elementor_pro"&&(after.builder?.mode!=="elementor_pro"||after.builder.elementorCoreActive!==true||after.builder.elementorProActive!==true))return fail("WP_ELEMENTOR_LAUNCH_UNVERIFIED");
  await d.assertApproved();
  await update({status:"verified",result:{homePageId:seeded.homePageId,connectorVersion:after.connectorVersion,builderMode:artifact.builderMode,...(artifact.builderMode==="elementor_pro"?{elementorPagesSeeded:seededBuilder.elementorPagesSeeded,elementorLicenseStatus:seededBuilder.elementorLicenseStatus||"not_assessed",elementorThemeBuilderTemplates:seededBuilder.elementorThemeBuilderTemplates||"not_imported"}:{}),verifiedAt:new Date().toISOString()}});
  return {siteUrl:artifact.siteUrl,themeSlug:artifact.themeSlug,status:"verified"};
 }catch(error){
  // After the reservation, a crash or network error cannot be safely replayed.
  // Preserve the destination lock and a bounded, non-secret diagnostic code.
  const diagnostic=error instanceof Error?error.message.replace(/[^a-z0-9_-]/gi,"").slice(0,120):"UNKNOWN";
  await update({status:"review_required",result:{code:"WP_INSPECTION_REQUIRED",diagnostic}}).catch(()=>undefined);
  return fail("WP_INSPECTION_REQUIRED_"+diagnostic);
 }
}
