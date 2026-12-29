import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {Textarea} from "../ui/textarea";
import {MAX_WORDPRESS_THEME_BYTES,parseWordPressArtifact,type WordPressBuilderMode} from "../../lib/wordpressDelivery";
import {toast} from "sonner";
async function fileArtifact(file:File){
 if(file.size>MAX_WORDPRESS_THEME_BYTES||!file.name.toLowerCase().endsWith(".zip"))throw Error("Choose a theme ZIP up to 2 MiB.");
 const bytes=await file.arrayBuffer();
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return {bytes:new Uint8Array(bytes),sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")};
}
async function authHeaders(){const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again.");return {Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};}
export function NativeWordPressDelivery({proposal,onChanged}:{proposal:any;onChanged:()=>Promise<void>}){
 const state=proposal.config?.nativeProject?.state;
 const artifact=state?.review?.wordpress;
 const [open,setOpen]=React.useState(false),[siteUrl,setSiteUrl]=React.useState(""),[slug,setSlug]=React.useState(""),[evidence,setEvidence]=React.useState(""),[file,setFile]=React.useState<File|null>(null),[username,setUsername]=React.useState(""),[password,setPassword]=React.useState(""),[isolated,setIsolated]=React.useState(false),[deployment,setDeployment]=React.useState<any>(null),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false),[builderMode,setBuilderMode]=React.useState<WordPressBuilderMode>(artifact?.builderMode||"gutenberg"),[pageCount,setPageCount]=React.useState<number|undefined>(undefined);
 const url="/api/admin/custom-projects/"+proposal.id;
 const refresh=async()=>{try{const r=await fetch(url+"/wordpress",{headers:await authHeaders(),cache:"no-store"});const p=await r.json();if(!r.ok)throw Error(p.error);setDeployment(p.deployment);}catch(e:any){setError(e.message||"Deployment status unavailable");}};
 React.useEffect(()=>{if(artifact){void refresh();setBuilderMode(artifact.builderMode||"gutenberg");setPageCount(artifact.pageCount);}},[proposal.id,artifact?.sha256]);
 if(!state||state.hold||!["in_delivery","review","approved","handed_over","closed"].includes(state.stage))return null;
 const selectSavedArchive=async()=>{
  setBusy(true);setError("");
  try{
   let digest=artifact?.sha256,themeSlug=artifact?.themeSlug,nextBuilderMode:WordPressBuilderMode=artifact?.builderMode||"gutenberg",nextPageCount:number|undefined=artifact?.pageCount;
   if(state.stage==="in_delivery"){
    const r=await fetch(url+"/production",{headers:await authHeaders(),cache:"no-store"});const p=await r.json();
    if(!r.ok||!p.build)throw Error("No saved production build. Generate and save a theme in the production workspace first.");
    digest=p.build.artifact_sha256;themeSlug=p.build.theme_slug;nextBuilderMode=p.build.plan?.builderMode==="elementor_pro"?"elementor_pro":"gutenberg";nextPageCount=Array.isArray(p.build.plan?.pages)?p.build.plan.pages.length:undefined;
   }
   if(!digest||!themeSlug)throw Error("No matching reviewed archive");
   const r=await fetch(url+"/production/archive/"+digest,{headers:await authHeaders(),cache:"no-store"});
   if(!r.ok)throw Error("The exact saved theme is unavailable. A manually reviewed theme may still be uploaded.");
   const selected=new File([await r.blob()],themeSlug+".zip",{type:"application/zip"});const hashed=await fileArtifact(selected);
   if(hashed.sha256!==digest)throw Error("Saved archive hash mismatch");
   setFile(selected);setSlug(themeSlug);setBuilderMode(nextBuilderMode);setPageCount(nextPageCount);
   if(state.stage==="in_delivery")setEvidence("");
   toast.success("Exact saved theme selected; no manual upload required.");
  }catch(e:any){setError(e.message);}finally{setBusy(false);}
 };
 const prepare=async()=>{
  if(!file)return;if(!window.confirm("I have reviewed this exact archive, verified the public content and responsive draft, and recorded genuine review evidence. Send this revision for customer approval?"))return;setBusy(true);setError("");
  try{const zip=await fileArtifact(file);const wordpress=parseWordPressArtifact({siteUrl,themeSlug:slug,sha256:zip.sha256,builderMode,pageCount});if(!wordpress||evidence.trim().length<10)throw Error("Enter the dedicated HTTPS destination, exact sitefoundry- theme slug and review evidence.");
   const r=await fetch(url+"/advance",{method:"POST",headers:await authHeaders(),body:JSON.stringify({stage:"review",evidence:evidence.trim(),wordpress})});
   const p=await r.json();if(!r.ok)throw Error(p.error||"Unable to record review");await onChanged();toast.success("Exact archive digest recorded for customer review");setOpen(false);setFile(null);
  }catch(e:any){setError(e.message);}finally{setBusy(false);}
 };
 const deploy=async()=>{
  if(!file||!artifact||!isolated)return;
  if(!window.confirm("Deploy the customer-approved theme to the confirmed clean dedicated WordPress site? This changes the remote site."))return;
  setBusy(true);setError("");
  try{const zip=await fileArtifact(file);if(zip.sha256!==artifact.sha256)throw Error("The selected ZIP differs from the reviewed archive.");
   let binary="";for(let i=0;i<zip.bytes.length;i+=8192)binary+=String.fromCharCode(...zip.bytes.subarray(i,i+8192));
   const r=await fetch(url+"/wordpress",{method:"POST",headers:await authHeaders(),body:JSON.stringify({confirm:true,isolated,username,applicationPassword:password,themeZipBase64:btoa(binary)})});
   const p=await r.json();if(!r.ok)throw Error(p.error||"Provisioning failed");toast.success("WordPress installation and connector launch checks verified");
  }catch(e:any){setError(e.message);}finally{setPassword("");setUsername("");setFile(null);setBusy(false);await refresh();await onChanged();}
 };
 return <section className="space-y-2 rounded-lg border p-3" aria-label="WordPress delivery"><h4 className="font-semibold">Automated WordPress delivery</h4>
  <p>Prepared dedicated WordPress installation with the <a href="/downloads/bennie-wordpress-connector.php.txt" download="sitefoundry-connector.php" className="underline">deployment connector</a>. The separately installable <a href="/downloads/bennie-growth-core.zip" download="bennie-growth-core.zip" className="underline">Bennie Growth Core plugin</a> provides independent enquiry forms and a WordPress lead inbox. Install and activate it in Plugins after the site is provisioned, then add the [bennie_growth_form] shortcode to the approved contact page. It does not require a Bennie account or hosted connection. Use a reviewed theme ZIP with a sitefoundry- slug and page seeding support. Existing populated websites need separate migration and full hosting backup.</p>
  {state.stage==="in_delivery"&&<Button type="button" variant="outline" onClick={()=>setOpen(v=>!v)}>Prepare automated WordPress review</Button>}
  {state.stage==="in_delivery"&&open&&<div className="space-y-2"><Input type="url" placeholder="https://dedicated-customer-site.com" aria-label="WordPress destination" value={siteUrl} onChange={e=>setSiteUrl(e.target.value)}/><Input placeholder="sitefoundry-custom-client" aria-label="Theme slug" value={slug} onChange={e=>setSlug(e.target.value)}/><label className="block space-y-1 text-xs font-medium">WordPress editor format<select aria-label="WordPress editor format" className="block w-full rounded border p-2" value={builderMode} disabled={busy||state.stage!=="in_delivery"} onChange={e=>setBuilderMode(e.target.value as WordPressBuilderMode)}><option value="gutenberg">Gutenberg Block Editor (default)</option><option value="elementor_pro">Elementor Pro (Core + Pro and licence required)</option></select></label><p className="text-xs text-slate-500">The Elementor Pro plugin and licence are not included in the ZIP. Elementor Core and Pro must both be active before provisioning this option.</p><Button type="button" variant="outline" disabled={busy} onClick={()=>void selectSavedArchive()}>Use latest saved production build</Button>{file&&<p className="text-xs">Selected: {file.name} · {builderMode==="elementor_pro"?"Elementor Pro":"Gutenberg"}</p>}<Input type="file" accept=".zip,application/zip" aria-label="Reviewed theme ZIP" onChange={e=>setFile(e.target.files?.[0]||null)}/><Textarea aria-label="Review evidence" placeholder="Staging preview, agreed revision and QA evidence. No credentials." value={evidence} onChange={e=>setEvidence(e.target.value)}/><Button disabled={busy||!file} onClick={()=>void prepare()}>Send exact revision for approval</Button></div>}
  {artifact&&<><p className="break-all">Approved artifact: {artifact.siteUrl} · {artifact.themeSlug} · {artifact.builderMode==="elementor_pro"?"Elementor Pro":"Gutenberg"} · SHA-256 {artifact.sha256}</p><p>Deployment: {deployment?.status||"not started"}</p>{artifact.builderMode==="elementor_pro"&&deployment?.status==="verified"&&<p className="text-xs text-amber-700">Elementor Core and Pro activation were confirmed for seeding. The Pro subscription/licence is not automatically verified, and header/footer Theme Builder templates are not imported or assigned by this connector. Complete those steps on the customer site before marking the Elementor experience fully configured.</p>}<Button variant="outline" size="sm" onClick={()=>void refresh()}>Refresh deployment status</Button></>}
  {deployment?.status==="review_required"||deployment?.status==="running"?<p className="text-amber-700">Remote state requires inspection. Do not retry or assign this hostname elsewhere.</p>:null}
  {state.stage==="approved"&&artifact&&!deployment&&(!proposal.config.customProjectAgreement.balanceDue||state.balance?.receipt)&&<div className="space-y-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>void selectSavedArchive()}>Load exact approved production ZIP</Button>{file&&<p className="text-xs">Selected: {file.name}</p>}<Input type="file" accept=".zip,application/zip" aria-label="Exact approved theme ZIP" onChange={e=>setFile(e.target.files?.[0]||null)}/><Input autoComplete="off" aria-label="WordPress administrator username" placeholder="WordPress username" value={username} onChange={e=>setUsername(e.target.value)}/><Input type="password" autoComplete="new-password" aria-label="WordPress application password" placeholder="WordPress application password" value={password} onChange={e=>setPassword(e.target.value)}/><label className="flex items-start gap-2"><input type="checkbox" checked={isolated} onChange={e=>setIsolated(e.target.checked)}/>I confirm this is the approved dedicated site, with no unrelated customer content and a hosting-level backup if needed.</label><Button disabled={busy||!file||!username||!password||!isolated} onClick={()=>void deploy()}>{busy?"Deploying and verifying…":"Provision approved WordPress build"}</Button><p>Credentials are used for this request only. Revoke the application password after handover.</p></div>}
  {error&&<p role="alert" className="text-rose-700">{error}</p>}
 </section>;
}
