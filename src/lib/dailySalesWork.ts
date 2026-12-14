export type SalesWorkItem={
 key:string; priority:0|1|2|3; title:string; reason:string; instructions:string; doneWhen:string; href:string; minutes:number; kind:"crm"|"routine"; dueAt?:string|null;
};
export type SalesWorkLog={action_key:string;outcome:"completed"|"blocked"|"reviewed";note:string;recorded_at:string};
export const DAILY_ROUTINES:SalesWorkItem[]=[
 {key:"qualify",priority:2,title:"Qualify five existing prospects",reason:"Build a viable pipeline before increasing volume.",instructions:"Open Prospect Explorer. Verify the real business, source, domain and website finding for five records. Review recipient eligibility separately; do not invent evidence.",doneWhen:"Save five reviewed records or document exactly why fewer could be reviewed.",href:"/admin/prospect_explorer",minutes:20,kind:"routine"},
 {key:"eligible-outreach",priority:2,title:"Prepare up to three eligible sales opportunities",reason:"Quality and relevance matter more than bulk volume.",instructions:"Select genuinely qualified records. Prepare one useful observation and personalised review or proposal. Check suppression and recipient-specific permission before using any sending workflow.",doneWhen:"Record actual qualified opportunities, approved drafts or the eligibility blocker. A draft is not a sent email.",href:"/admin/outreach_lab",minutes:15,kind:"routine"},
 {key:"organic",priority:3,title:"Advance one organic acquisition asset",reason:"Create durable inbound demand.",instructions:"Review a keyword/intent hypothesis and evidence. Draft or improve a useful article with a relevant service CTA; verify claims before publishing.",doneWhen:"Save a reviewed article or landing-page improvement in the CMS; note its title and actual state.",href:"/admin/blog",minutes:20,kind:"routine"},
 {key:"partner",priority:3,title:"Research one relevant referral partner",reason:"Diversify away from unsolicited outreach.",instructions:"Identify one suitable agency or service provider and verify its fit. Prepare a scoped partner brief; do not promise unapproved terms or send without permission.",doneWhen:"Record the partner fit and next authorised step, or a clear reason for rejection.",href:"/admin/affiliates",minutes:10,kind:"routine"},
 {key:"review",priority:3,title:"Review today's commercial outcomes",reason:"Keep next actions tied to real progress.",instructions:"Review enquiries, proposals, provider-verified payments and acquisition costs. Record tomorrow's top blocker. Do not report proposals or draft emails as revenue.",doneWhen:"Record actual outcomes and the next priority.",href:"/admin/sales_home",minutes:5,kind:"routine"},
];
export function rankSalesWork(items:SalesWorkItem[],logs:SalesWorkLog[]){
 const latest=new Map<string,SalesWorkLog>();
 for(const l of logs){const existing=latest.get(l.action_key);if(!existing||l.recorded_at>existing.recorded_at)latest.set(l.action_key,l);}
 return [...items].sort((a,b)=>a.priority-b.priority||String(a.dueAt||"9999").localeCompare(String(b.dueAt||"9999"))||a.key.localeCompare(b.key)).map(item=>({...item,log:latest.get(item.key)||null,finished:item.kind==="routine"&&latest.get(item.key)?.outcome==="completed"}));
}
