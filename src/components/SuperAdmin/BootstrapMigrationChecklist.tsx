import { useState } from "react";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
const groups=[
  {label:"Required to connect the application and Vault",keys:["VITE_SUPABASE_URL","VITE_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY"],note:"Keep all three on the destination host. The server role key must remain server-only."},
  {label:"Alternative hosting configuration profile",keys:["NODE_ENV","APP_CONFIG_PROFILE"],note:"Outside Vercel, use production for both values only on the intended production host. This enables the configuration subsystem, not all hosting-specific features."},
  {label:"Keep for enabled production infrastructure",keys:["CRON_SECRET","VERCEL_TOKEN","VERCEL_PROJECT_ID","VERCEL_TEAM_ID","UPSTASH_REDIS_REST_URL","UPSTASH_REDIS_REST_TOKEN","ABUSE_RATE_LIMIT_HASH_SECRET"],note:"Retain scheduler, domain-management and shared abuse-protection credentials where in use. Some deployment account identifiers must change when moving accounts."},
  {label:"Keep build, public and feature settings",keys:["VITE_UNIFIED_FUNNEL_TIERS_ENABLED","UNIFIED_FUNNEL_TIERS_ENABLED","STRIPE_PUBLISHABLE_KEY","NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],note:"Build-time or browser values need separate handling and a rebuild where required; the live source inventory is authoritative."},
  {label:"Candidates only after Vault adoption and verification",keys:["OPENAI_API_KEY","DEEPSEEK_API_KEY","STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","RESEND_WEBHOOK_SECRET","HOSTINGER_MAIL_WEBHOOK_SECRET","RESEND_RECEIVING_API_KEY","SALES_REPLY_TO","RESEND_FROM_EMAIL"],note:"Do not remove production fallbacks merely because a Vault row exists. Confirm each dependency, provider connection, checkout or webhook delivery, and the rollback path first."},
];
const steps=["Export source variable names and compare destination scopes","Verify database, authentication and Vault access on destination","Adopt or restore credentials and verify provider access","Verify billing, checkout, email, webhooks and scheduled jobs","Test authenticated admin and customer workflows","Deploy destination and verify domain before switching traffic","Remove redundant values only after verified rollback and source audit"];
export default function BootstrapMigrationChecklist(){
  const [checked,setChecked]=useState<boolean[]>(steps.map(()=>false));
  function download(){const text=groups.map(g=>"# "+g.label+"\n# "+g.note+"\n"+g.keys.map(k=>k+"=").join("\n")).join("\n\n")+"\n";const url=URL.createObjectURL(new Blob([text],{type:"text/plain"}));const a=document.createElement("a");a.href=url;a.download="bennie-bootstrap-review.env.example";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <Card className="space-y-4 p-6"><div><h2 className="text-xl font-semibold">Bootstrap &amp; production migration checklist</h2><p className="text-sm text-muted-foreground">This is a review guide, not a declaration that other variables may be removed. Use the live project scan for the exact deployment list.</p></div>
    {groups.map(g=><div key={g.label} className="space-y-1 rounded border p-3"><h3 className="font-medium">{g.label}</h3><p className="text-xs text-muted-foreground">{g.note}</p><div className="flex flex-wrap gap-2">{g.keys.map(k=><code key={k} className="rounded bg-muted px-1 text-xs">{k}</code>)}</div></div>)}
    <Button variant="outline" onClick={download}>Export bootstrap review template</Button>
    <h3 className="font-semibold">Release acceptance ({checked.filter(Boolean).length}/{steps.length})</h3>
    {steps.map((s,i)=><label key={s} className="flex gap-2 text-sm"><input type="checkbox" checked={checked[i]} onChange={e=>setChecked(old=>old.map((v,j)=>i===j?e.target.checked:v))}/>{s}</label>)}
    <p className="text-xs text-muted-foreground">Checklist selections are local to this screen and do not execute any production change.</p>
  </Card>;
}
