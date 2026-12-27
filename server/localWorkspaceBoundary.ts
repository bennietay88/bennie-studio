/** Strict loopback-only Host/Origin checks also reject DNS rebinding. */
export function localWorkspaceRequestAllowed(request:{host?:string;origin?:string;fetchSite?:string;remoteAddress?:string},host:string,origin:string){
 return request.host===host&&["127.0.0.1","::ffff:127.0.0.1"].includes(request.remoteAddress||"")&&(!request.origin||request.origin===origin)&&(!request.fetchSite||["same-origin","none"].includes(request.fetchSite));
}
const id="[0-9a-fA-F-]{36}";
const rules:[string,RegExp][]=[
 ["POST",/^\/api\/admin\/prospect-duplicates$/],
 ["POST",/^\/api\/admin\/preview-manager$/],
 ["GET",/^\/api\/local-workspace\/instance$/],
 ["GET",/^\/api\/local-workspace\/resources-management$/],
 ["POST",/^\/api\/local-workspace\/resources-management$/],
 ["GET",/^\/api\/local-workspace\/revenue-os(?:\/goals)?$/],
 ["POST",/^\/api\/local-workspace\/revenue-os(?:\/(discover|google|monitor|team|google-consent|social-preview|social-publish|social-metrics|automation-settings|social-schedule|execution|business-plan))?$/],
 ["GET",/^\/api\/local-workspace\/demand$/],
 ["POST",/^\/api\/local-workspace\/demand$/],
 ["GET",/^\/api\/local-workspace\/seo-health$/],
 ["POST",/^\/api\/local-workspace\/seo-health$/],
 ["GET",new RegExp("^/api/local-workspace/customers/"+id+"/mail$")],
 ["POST",new RegExp("^/api/local-workspace/customers/"+id+"/(prepare-review|send|reconcile)$")],
 ["GET",/^\/api\/local-workspace\/(summary|customers|tasks)$/],
 ["GET",/^\/api\/local-workspace\/sprint\/(journal|metrics)$/],
 ["POST",/^\/api\/local-workspace\/sprint\/journal$/],
 ["GET",/^\/api\/local-workspace\/operating(?:\/(journal|crm))?$/],
 ["POST",/^\/api\/local-workspace\/operating$/],
 ["PATCH",new RegExp("^/api/admin/leads/"+id+"/status$")],
 ["PATCH",new RegExp("^/api/admin/leads/"+id+"/archive$")],
 ["GET",/^\/api\/local-operations\/models$/],
 ["POST",/^\/api\/local-operations\/(research|discover|draft|finance|screenshot|pdf)$/],
 ["GET",/^\/api\/local-operations\/status$/],
 ["POST",/^\/api\/local-operations\/control$/],
 ["GET",/^\/api\/local-outreach\/status$/],
 ["GET",/^\/api\/admin\/outreach-completion\/report$/],
 ["POST",/^\/api\/admin\/outreach-completion\/experiments$/],
 ["POST",new RegExp("^/api/admin/outreach-completion/experiments/"+id+"/(assign|state)$")],
 ["GET",new RegExp("^/api/admin/outreach-completion/experiments/"+id+"/preview/"+id+"$")],
 ["GET",/^\/api\/admin\/sales-automation\/campaign-management$/],
 ["POST",/^\/api\/admin\/sales-automation\/campaign-management$/],
 ["GET",/^\/api\/local-outreach\/automation$/],
 ["POST",/^\/api\/local-outreach\/automation$/],
 ["POST",/^\/api\/local-outreach\/run$/],
 ["GET",/^\/api\/admin\/sales-inbox$/],
 ["GET",new RegExp("^/api/jobs/"+id+"$")],
 ["POST",new RegExp("^/api/admin/prospects/"+id+"/preview/generate$")],
 ["GET",new RegExp("^/api/admin/prospects/"+id+"/engagement$")],
 ["POST",new RegExp("^/api/admin/prospects/"+id+"/(outreach|follow-up|follow-up-plan|reactivate|recalculate-score)$")],
 ["POST",/^\/api\/admin\/prospects\/(import|bulk|bulk-outreach-remarks)$/],
 ["PATCH",new RegExp("^/api/admin/sales-tasks/"+id+"$")],
 ["GET",/^\/api\/admin\/sales-automation\/template-prospects$/],
 ["GET",new RegExp("^/api/admin/sales-automation/template-context/"+id+"$")],
 ["GET",/^\/api\/admin\/sales-automation\/templates$/],
 ["PATCH",/^\/api\/admin\/sales-automation\/templates$/],
 ["GET",/^\/api\/admin\/sales-automation\/local-worker$/]
];
export function localWorkspaceApiAllowed(method:string,pathname:string){
 return rules.some(([verb,rule])=>verb===method&&rule.test(pathname));
}
