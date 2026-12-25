import { createHash } from "node:crypto";
import { salesPreviewActive, salesPreviewExpiresAt } from "../src/lib/prospectPreviewLifetime.js";

type Dependencies = {
  app: any;
  rateLimit: (options: any) => any;
  supabaseAdmin: any;
  publicAppUrl: () => string;
};

export function registerPublicProspectPreviewRoutes({ app, rateLimit, supabaseAdmin, publicAppUrl }: Dependencies) {
  app.get(
    "/api/public/prospect-preview/:previewId",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 120, keyPrefix: "prospect-preview-read" }),
    async (req: any, res: any) => {
      res.setHeader?.("Cache-Control", "private, no-store");
      res.setHeader?.("Referrer-Policy", "no-referrer");
      res.setHeader?.("X-Robots-Tag", "noindex, nofollow");
      const requestedId = String(req.params.previewId || "").trim();
      const isShortShareToken = /^s_[A-Za-z0-9_-]{20}$/.test(requestedId);
      if ((!isShortShareToken && (requestedId.length < 8 || requestedId.length > 160))) {
        return res.status(404).json({ error: "Preview not found." });
      }
      try {
        let leadQuery = supabaseAdmin.from("leads")
          .select("id,name,business_id,preview_id,raw_fields,source")
          .eq("source", "sales_preview");
        leadQuery = isShortShareToken
          ? leadQuery.contains("raw_fields", { previewShareToken: requestedId })
          : leadQuery.eq("preview_id", requestedId);
        const { data: lead, error: leadError } = await leadQuery.maybeSingle();
        if (leadError) throw leadError;
        if (!lead?.business_id) return res.status(404).json({ error: "Preview not found." });
        const previewId = String(lead.preview_id || requestedId);

        const raw = lead.raw_fields && typeof lead.raw_fields === "object" ? lead.raw_fields : {};
        // When a capability token exists, the internal preview identifier is
        // not an alternative credential. Only genuine pre-token legacy rows
        // can still resolve using the original identifier.
        if (raw.previewShareToken && (!isShortShareToken || raw.previewShareToken !== requestedId)) {
          return res.status(404).json({ error: "Preview not found." });
        }
        const summary = raw.salesPreviewSummary && typeof raw.salesPreviewSummary === "object" ? raw.salesPreviewSummary : null;
        if (!summary || typeof raw.previewWebsiteId !== "string" || !raw.previewWebsiteId
          || raw.previewBusinessId !== lead.business_id) {
          return res.status(404).json({ error: "Preview not found." });
        }
        // Newly issued share links have a bounded lifetime. An explicit revocation
        // or invalid expiry must never fall through to the legacy path.
        if (raw.previewShareRevokedAt) return res.status(404).json({ error: "Preview not found." });
        if (!salesPreviewActive(raw)) {
          return res.status(410).json({ error: "This website preview link has expired.", code: "PREVIEW_EXPIRED" });
        }
        const { data: business, error: businessError } = await supabaseAdmin.from("businesses")
          .select("id,owner_id").eq("id", lead.business_id).maybeSingle();
        if (businessError) throw businessError;
        // A sales preview is not an access grant to a converted customer's site.
        if (!business || business.owner_id) return res.status(404).json({ error: "Preview not found." });
        const { data: website, error: websiteError } = await supabaseAdmin.from("websites")
          .select("id,business_id,theme,pages,seo,status,updated_at")
          .eq("business_id", lead.business_id).eq("id", raw.previewWebsiteId)
          .maybeSingle();
        if (websiteError) throw websiteError;
        if (!website || website.business_id !== lead.business_id || website.id !== raw.previewWebsiteId
          || !["published", "draft"].includes(website.status)) return res.status(404).json({ error: "Preview not found." });

        return res.json({
          preview: {
            previewId,
            businessName: String(raw.previewProfile?.businessName || raw.businessName || lead.name || "Your business").slice(0, 160),
            businessType: String(raw.industry || raw.businessTypeId || "").slice(0, 160),
            sourceUrl: String(raw.previewProfile?.sourceUrl || raw.websiteUrl || "").slice(0, 500),
            expiresAt: new Date(salesPreviewExpiresAt(raw)).toISOString(),
            // Do not expose the /w business route as an alternative to the token gate.
            headline: String(summary.headline || "").slice(0, 220),
            opportunitySummary: String(summary.opportunitySummary || "").slice(0, 700),
            proposedStructure: Array.isArray(summary.proposedStructure) ? summary.proposedStructure.slice(0, 5) : [],
            proofSignals: Array.isArray(summary.proofSignals) ? summary.proofSignals.slice(0, 8) : [],
            primaryConversionPath: String(summary.primaryConversionPath || "").slice(0, 160),
            recommendedProduct: summary.recommendedProduct || null,
            website: {
              id: website.id,
              businessId: website.business_id,
              theme: website.theme || {},
              pages: Array.isArray(website.pages) ? website.pages.slice(0, 5) : [],
              seo: website.seo || {},
              status: website.status || "draft",
              updatedAt: website.updated_at ? new Date(website.updated_at).getTime() : Date.now(),
            },
          },
        });
      } catch (error: any) {
        console.error("Prospect preview read failed");
        return res.status(500).json({ error: "Preview could not be loaded." });
      }
    },
  );
  // Mark a real, visible page open. Until this signal arrives the link remains
  // subject to the three-day unopened-link deadline.
  app.post("/api/public/prospect-preview/:previewId/events",
    rateLimit({windowMs:60*60*1000,max:180,keyPrefix:"prospect-preview-events"}),
    async(req:any,res:any)=>{
      res.setHeader?.("Cache-Control","private, no-store");
      res.setHeader?.("Referrer-Policy","no-referrer");
      const token=String(req.params.previewId||"").trim();
      const body=req.body&&typeof req.body==="object"?req.body:{};
      const sessionId=String(body.sessionId||"");
      const eventId=String(body.eventId||"");
      const eventType=String(body.eventType||"");
      const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const allowed=new Set(["pricing_clicked","demo_clicked","website_opened","original_site_clicked"]);
      if(!/^s_[A-Za-z0-9_-]{20}$/.test(token)||!uuid.test(sessionId)||!uuid.test(eventId)||!allowed.has(eventType))
        return res.status(400).json({error:"Invalid preview activity event."});
      try{
        const {data:lead,error}=await supabaseAdmin.from("leads").select("id,business_id,raw_fields,source")
          .eq("source","sales_preview").contains("raw_fields",{previewShareToken:token}).maybeSingle();
        if(error)throw error;
        const raw=lead?.raw_fields&&typeof lead.raw_fields==="object"?lead.raw_fields:{};
        if(!lead||raw.previewShareToken!==token||raw.previewShareRevokedAt||raw.customerBusinessId||!salesPreviewActive(raw))
          return res.status(410).json({error:"This website preview link has expired.",code:"PREVIEW_EXPIRED"});
        const prospectId=String(raw.prospectId||"");
        if(!uuid.test(prospectId))return res.status(404).json({error:"Preview not found."});
        const authorization=String(req.headers?.authorization||"");
        const bearer=/^Bearer ([^\s,]+)$/i.exec(authorization)?.[1];
        if(bearer&&bearer.length<=8192){
          const {data:{user},error:authError}=await supabaseAdmin.auth.getUser(bearer);
          if(!authError&&user?.id){
            const {data:profile,error:profileError}=await supabaseAdmin.from("profiles").select("role,status").eq("id",user.id).maybeSingle();
            if(profileError)throw profileError;
            if(profile?.status==="active"&&["super_admin","platform_staff"].includes(profile.role))return res.json({success:true,staffInspection:true});
          }
        }
        const pagePath=String(body.metadata?.pagePath||"").trim();
        const safePath=pagePath.startsWith("/")&&!pagePath.startsWith("//")?pagePath.slice(0,200):"";
        const sessionHash=createHash("sha256").update("bennie-preview-session:"+sessionId).digest("hex");
        const {data:recorded,error:recordError}=await supabaseAdmin.rpc("record_prospect_preview_event",{
          p_event_id:eventId,p_lead_id:lead.id,p_prospect_id:prospectId,p_preview_id:String(lead.id),
          p_session_hash:sessionHash,p_event_type:eventType,p_occurred_at:new Date().toISOString(),
          p_metadata:safePath?{pagePath:safePath}:{},
        });
        if(recordError)throw recordError;
        return res.json({success:true,...(recorded||{})});
      }catch(error:any){
        console.error("[Prospect Preview Event] Failed:",error?.message||error);
        return res.status(503).json({error:"Preview activity could not be recorded."});
      }
    });

  app.post("/api/public/prospect-preview/:previewId/viewed",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 30, keyPrefix: "prospect-preview-viewed" }),
    async (req: any, res: any) => {
      res.setHeader?.("Cache-Control", "private, no-store");
      const token=String(req.params.previewId||"").trim();
      if(!/^s_[A-Za-z0-9_-]{20}$/.test(token))return res.status(404).json({error:"Preview not found."});
      try{
        const {data:lead,error}=await supabaseAdmin.from("leads").select("id,raw_fields,source").eq("source","sales_preview").contains("raw_fields",{previewShareToken:token}).maybeSingle();
        if(error)throw error;
        const raw=lead?.raw_fields&&typeof lead.raw_fields==="object"?lead.raw_fields:{};
        if(!lead||raw.previewShareToken!==token||raw.previewShareRevokedAt||raw.customerBusinessId||!salesPreviewActive(raw))return res.status(410).json({error:"This three-day website preview link has expired.",code:"PREVIEW_EXPIRED"});
        // Staff open these links while reviewing their work. Authenticate the
        // optional bearer token server-side so that an internal inspection does
        // not count as the prospect opening the link or extend its lifetime.
        const authorization=String(req.headers?.authorization||"");
        const bearer=/^Bearer ([^\s,]+)$/i.exec(authorization)?.[1];
        if(bearer&&bearer.length<=8192){
          const {data:{user},error:authError}=await supabaseAdmin.auth.getUser(bearer);
          if(!authError&&user?.id){
            const {data:profile,error:profileError}=await supabaseAdmin.from("profiles").select("role,status").eq("id",user.id).maybeSingle();
            if(profileError)throw profileError;
            if(profile?.status==="active"&&["super_admin","platform_staff"].includes(profile.role))return res.json({success:true,staffInspection:true,expiresAt:new Date(salesPreviewExpiresAt(raw)).toISOString()});
          }
        }
        const sessionId=String(req.body?.sessionId||"");
        const eventId=String(req.body?.eventId||"");
        const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if(uuid.test(sessionId)&&uuid.test(eventId)&&uuid.test(String(raw.prospectId||""))){
          const sessionHash=createHash("sha256").update("bennie-preview-session:"+sessionId).digest("hex");
          const {error:activityError}=await supabaseAdmin.rpc("record_prospect_preview_event",{
            p_event_id:eventId,p_lead_id:lead.id,p_prospect_id:String(raw.prospectId),p_preview_id:String(lead.id),
            p_session_hash:sessionHash,p_event_type:"preview_view",p_occurred_at:new Date().toISOString(),
            p_metadata:{pagePath:"/p/preview"},
          });
          if(activityError)throw activityError;
        }
        const issued=Date.parse(String(raw.previewShareIssuedAt||raw.previewPublishedAt||""));
        const viewedAt=Number.isFinite(Date.parse(String(raw.previewShareViewedAt||"")))?raw.previewShareViewedAt:new Date().toISOString();
        const priorExpiry=Date.parse(String(raw.previewShareExpiresAt||""));
        const expiresAt=new Date(raw.previewShareViewedAt&&Number.isFinite(priorExpiry)?Math.min(issued+7*86_400_000,priorExpiry):issued+7*86_400_000).toISOString();
        const next={...raw,previewShareViewedAt:viewedAt,previewShareExpiresAt:expiresAt};
        const {error:updateError}=await supabaseAdmin.from("leads").update({raw_fields:next}).eq("id",lead.id).contains("raw_fields",{previewShareToken:token}).is("raw_fields->>previewShareRevokedAt",null).is("raw_fields->>customerBusinessId",null);
        if(updateError)throw updateError;
        return res.json({success:true,expiresAt});
      }catch{return res.status(503).json({error:"Preview view could not be recorded."});}
    });
  // Request only: never issue a new token or send an email on a public request.
  app.post("/api/public/prospect-preview/:previewId/renewal-request",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 8, keyPrefix: "prospect-preview-renewal" }),
    async (req: any, res: any) => {
      res.setHeader?.("Cache-Control", "private, no-store");
      const token = String(req.params.previewId || "").trim();
      const email = String(req.body?.email || "").trim().toLowerCase();
      const kind = String(req.body?.kind || "");
      if (!/^s_[A-Za-z0-9_-]{20}$/.test(token) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || !["new_link","new_preview"].includes(kind)) return res.status(400).json({ error: "Enter a valid email and request type." });
      try {
        const {data:lead,error} = await supabaseAdmin.from("leads").select("id,business_id,raw_fields,source")
          .eq("source","sales_preview").contains("raw_fields",{previewShareToken:token}).maybeSingle();
        if(error) throw error;
        const raw = lead?.raw_fields || {};
        if(!lead || raw.previewShareToken !== token || raw.previewShareRevokedAt) return res.status(404).json({error:"Preview not found. Contact Bennie Studio to request another concept."});
        const prospectId=String(raw.prospectId||"");
        if(!/^[0-9a-f-]{36}$/i.test(prospectId)) return res.status(404).json({error:"Contact Bennie Studio to request another concept."});
        const {data:prospect,error:prospectError}=await supabaseAdmin.from("prospects").select("id,converted_business_id,deleted_at")
          .eq("id",prospectId).maybeSingle();
        if(prospectError)throw prospectError;
        if(!prospect || prospect.deleted_at || prospect.converted_business_id) return res.status(404).json({error:"Contact Bennie Studio to request another concept."});
        const digest=createHash("sha256").update("preview-renewal:"+lead.id+":"+token+":"+email+":"+kind).digest("hex");
        const id=digest.slice(0,8)+"-"+digest.slice(8,12)+"-5"+digest.slice(13,16)+"-a"+digest.slice(17,20)+"-"+digest.slice(20,32);
        const now=new Date().toISOString();
        const {error:taskError}=await supabaseAdmin.from("sales_tasks").upsert({
          id, prospect_id:prospectId, title:kind==="new_link"?"Requested a fresh preview link":"Requested a new website concept",
          task_type:"preview_renewal", status:"open", priority:"high", due_at:now,
          notes:"Requester email (unverified): "+email+". Verify identity and recipient preferences before sharing a new link. Do not automatically send or renew.",
          metadata:{source:"preview_renewal_request",leadId:lead.id,requestKind:kind,requesterEmail:email},updated_at:now,
        },{onConflict:"id",ignoreDuplicates:true});
        if(taskError)throw taskError;
        return res.json({success:true});
      }catch{return res.status(503).json({error:"Request could not be recorded. Please contact Bennie Studio."});}
    });
}
