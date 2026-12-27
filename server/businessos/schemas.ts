import {z} from "zod";
const homeSchema=(()=>{
// home
const input = z.discriminatedUnion("action",[
 z.object({action:z.literal("queue"),businessId:z.string().uuid().nullable(),instruction:z.string().trim().min(1).max(8000)}),
 z.object({action:z.literal("cancel"),id:z.string().uuid()}),
 z.object({action:z.literal("retry"),id:z.string().uuid()}),
 z.object({action:z.literal("updateBusiness"),id:z.string().uuid(),objective:z.string().trim().min(1).max(500),monthlyTarget:z.number().nonnegative().max(100000000).nullable()})
]);
return input;
})();
export const homeInput=homeSchema;

const growthSchema=(()=>{
// growth
const kind=z.enum(["opportunity","prospect","seo","affiliate"]);
const stage=z.enum(["research","ready","testing","completed","archived"]);
const fields=z.object({
 businessId:z.string().uuid(),kind,title:z.string().trim().min(1).max(200),
 evidence:z.string().trim().max(3000),sourceUrl:z.string().max(1000).url().refine(v=>/^https?:\/\//i.test(v)).nullable(),
 nextAction:z.string().trim().min(1).max(1000),metric:z.string().trim().max(300),
 priority:z.enum(["high","medium","low"])
});
const input =z.discriminatedUnion("action",[
 fields.extend({action:z.literal("create")}),
 fields.extend({action:z.literal("edit"),id:z.string().uuid()}),
 z.object({action:z.literal("stage"),id:z.string().uuid(),stage}),
 z.object({action:z.literal("draft"),id:z.string().uuid()})
]);
return input;
})();
export const growthInput=growthSchema;

const operationsSchema=(()=>{
// operations
const uuid=z.string().uuid();
const short=z.string().trim().min(1).max(200);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;});
const campaignStatus=z.enum(["planned","active","paused","completed","archived"]);
const stage=z.enum(["draft","review","ready","done","archived"]);
const item=z.object({businessId:uuid,campaignId:uuid.nullable(),kind:z.enum(["content","social","marketplace","sales"]),title:short,channel:short.max(100),brief:z.string().trim().max(4000),dueOn:day.nullable(),outcome:z.string().trim().max(2000)});
const campaign=z.object({businessId:uuid,name:short,channel:short.max(100),objective:z.string().trim().min(1).max(1000),successMetric:z.string().trim().max(300)});
const input =z.discriminatedUnion("action",[
 campaign.extend({action:z.literal("campaign")}),
 z.object({action:z.literal("campaignStatus"),id:uuid,status:campaignStatus}),
 item.extend({action:z.literal("item")}),
 item.extend({action:z.literal("editItem"),id:uuid}),
 z.object({action:z.literal("itemStage"),id:uuid,stage}),
 z.object({action:z.literal("draft"),id:uuid}),
 z.object({action:z.literal("money"),businessId:uuid,campaignId:uuid.nullable(),kind:z.enum(["revenue","refund","expense"]),amount:z.string().regex(/^\d{1,10}(\.\d{1,2})?$/).refine(v=>Number(v)>0),currency:z.enum(["MYR","SGD","GBP","USD","EUR"]),occurredOn:day,source:short.max(100),externalRef:short,note:z.string().trim().max(1000)}),
 z.object({action:z.literal("voidMoney"),id:uuid,reason:z.string().trim().min(1).max(1000)})
]);
return input;
})();
export const operationsInput=operationsSchema;

const dailySchema=(()=>{
// daily
const input =z.discriminatedUnion("action",[z.object({action:z.literal("generate")}),z.object({action:z.literal("draft"),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)})]);
return input;
})();
export const dailyInput=dailySchema;

const executionSchema=(()=>{
// execution
const uuid=z.string().uuid();
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;});
const observation=z.object({businessId:uuid,channel:z.string().trim().min(1).max(100),date:day,metric:z.enum(["visits","impressions","clicks","orders","leads","earnings","spend"]),value:z.string().regex(/^\d{1,13}(\.\d{1,4})?$/),unit:z.enum(["count","MYR","USD"]),sourceRef:z.string().trim().min(1).max(300)}).refine(v=>["earnings","spend"].includes(v.metric)?v.unit!=="count":v.unit==="count"&&/^\d+$/.test(v.value));
const input =z.discriminatedUnion("action",[
 z.object({action:z.literal("import"),rows:z.array(observation).min(1).max(200)}),
 z.object({action:z.literal("analyse"),businessId:uuid.nullable(),focus:z.enum(["revenue","prospecting","seo","affiliate","marketplace","content","social"])}),
 z.object({action:z.literal("propose"),businessId:uuid,taskId:uuid,title:z.string().trim().min(1).max(200),channel:z.string().trim().min(1).max(100),deliverable:z.string().trim().min(1).max(12000)}),
 z.object({action:z.literal("review"),id:uuid,decision:z.enum(["approved","rejected"])}),
 z.object({action:z.literal("complete"),id:uuid,outcome:z.string().trim().min(1).max(2000)})
]);
return input;
})();
export const executionInput=executionSchema;

const workerSchema=(()=>{
// worker
const input =z.discriminatedUnion("action",[
 z.object({action:z.literal("claim")}),
 z.object({action:z.literal("finish"),id:z.string().uuid(),leaseId:z.string().uuid(),status:z.enum(["completed","blocked","failed"]),output:z.string().max(60000)})
]);
return input;
})();
export const workerInput=workerSchema;


export const intelligenceInput=z.discriminatedUnion("action",[
 z.object({action:z.literal("update_market"),businessId:z.string().uuid(),marketCode:z.enum(["MY","SG","GB","GLOBAL"])}),
 z.object({action:z.literal("queue_recommendation"),businessId:z.string().uuid(),title:z.string().trim().min(1).max(200),brief:z.string().trim().min(1).max(4000),automationKey:z.string().trim().min(1).max(180)}),
 z.object({action:z.literal("start_integration_setup"),businessId:z.string().uuid(),provider:z.enum(["whatsapp_business","google_business_profile"])}),
 z.object({action:z.literal("configure_whatsapp"),businessId:z.string().uuid(),phoneNumberId:z.string().regex(/^[0-9]{5,40}$/),whatsappBusinessAccountId:z.string().regex(/^[0-9]{5,40}$/),displayName:z.string().trim().max(200).optional()}),
 z.object({action:z.literal("set_automation_rule"),businessId:z.string().uuid(),ruleKey:z.enum(["lead.created","traffic.no_leads","spend.no_conversion","task.overdue","competitor.change"]),enabled:z.boolean()}),
 z.object({action:z.literal("process_events")}),
 z.object({action:z.literal("add_competitor"),businessId:z.string().uuid(),name:z.string().trim().min(1).max(200),websiteUrl:z.string().url().max(1000).refine(v=>v.startsWith("https://")),marketCode:z.enum(["MY","SG","GB"])}),
 z.object({action:z.literal("record_competitor_observation"),businessId:z.string().uuid(),watchlistId:z.string().uuid(),observationType:z.enum(["offer_change","service_change","content_change","pricing_change","local_visibility","review_signal","other"]),summary:z.string().trim().min(1).max(3000),sourceUrl:z.string().url().max(1000).refine(v=>v.startsWith("https://")),confidence:z.enum(["low","medium","high"]),recommendedOpportunity:z.string().trim().max(1000).optional()})
]);


export const messagingInput=z.discriminatedUnion("action",[
 z.object({action:z.literal("record_consent"),businessId:z.string().uuid(),contactId:z.string().uuid(),consentSource:z.string().trim().min(8).max(500),consentAt:z.string().datetime({offset:true})}),
 z.object({action:z.literal("opt_out"),businessId:z.string().uuid(),contactId:z.string().uuid()}),
 z.object({action:z.literal("draft_reply"),businessId:z.string().uuid(),contactId:z.string().uuid(),conversationId:z.string().uuid(),body:z.string().trim().min(1).max(4000)})
]);
