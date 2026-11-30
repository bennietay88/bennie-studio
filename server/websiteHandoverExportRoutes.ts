import { gzipSync } from "node:zlib";
import { buildPortableWebsiteFiles } from "../src/lib/websiteHandover.js";

type Dependencies = {
  app: any;
  authenticate: any;
  getProfileForUser: (userId: string) => Promise<any>;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  supabaseAdmin: any;
  sanitizeFileName: (value: string) => string;
};

const EXPORT_PAGE_SIZE = 1000;

async function fetchAllExportRows(createQuery: () => any) {
  const allRows: any[] = [];
  for (let offset = 0; ; offset += EXPORT_PAGE_SIZE) {
    const { data, error } = await createQuery().range(offset, offset + EXPORT_PAGE_SIZE - 1);
    if (error) throw error;
    const page = data || [];
    allRows.push(...page);
    if (page.length < EXPORT_PAGE_SIZE) return allRows;
  }
}

export function buildWebsiteHandoverTarGz(files: Array<{ name: string; content: string }>) {
  const blocks: Buffer[] = [];
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    if (name.length > 100) throw new Error("EXPORT_FILENAME_TOO_LONG");
    const content = Buffer.from(file.content, "utf8");
    const header = Buffer.alloc(512, 0);
    name.copy(header, 0);
    header.write("0000644\0", 100, 8, "ascii");
    header.write("0000000\0", 108, 8, "ascii");
    header.write("0000000\0", 116, 8, "ascii");
    header.write(`${content.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
    header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, "0")}\0`, 136, 12, "ascii");
    header.fill(0x20, 148, 156);
    header.write("0", 156, 1, "ascii");
    Buffer.from("ustar\0", "ascii").copy(header, 257);
    Buffer.from("00", "ascii").copy(header, 263);
    const checksum = header.reduce((total, value) => total + value, 0);
    header.write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
    blocks.push(header, content);
    const padding = (512 - (content.length % 512)) % 512;
    if (padding) blocks.push(Buffer.alloc(padding));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks), { level: 6 });
}

export function registerWebsiteHandoverExportRoutes({
  app,
  authenticate,
  getProfileForUser,
  assertBusinessAdminAccess,
  handleAccessError,
  supabaseAdmin,
  sanitizeFileName,
}: Dependencies) {
  app.get("/api/account/website-export", authenticate, async (req: any, res: any) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!profile.business_id) return res.status(404).json({ error: "No business found for this account" });
      await assertBusinessAdminAccess(req.user.id, profile.business_id);

      const [
        { data: business, error: businessError },
        publishedWebsites,
        leads,
        appointments,
        posts,
        products,
      ] = await Promise.all([
        supabaseAdmin.from("businesses").select("id,name,subdomain,custom_domain,custom_domain_status,site_url,seo_settings,handover_grace_until").eq("id", profile.business_id).single(),
        fetchAllExportRows(() => supabaseAdmin.from("websites").select("id,slug,status,pages,theme,seo,updated_at").eq("business_id", profile.business_id).eq("status", "published").order("updated_at", { ascending: false }).order("id", { ascending: true })),
        fetchAllExportRows(() => supabaseAdmin.from("leads").select("id,name,email,phone,message,status,source,score,notes,raw_fields,automation_score,automation_next_action,automation_temperature,last_follow_up_at,next_follow_up_at,first_response_at,response_channel,last_active_at,created_at").eq("business_id", profile.business_id).order("created_at", { ascending: true }).order("id", { ascending: true })),
        fetchAllExportRows(() => supabaseAdmin.from("appointments").select("id,customer_name,customer_email,service,date,time,status,created_at,updated_at").eq("business_id", profile.business_id).order("date", { ascending: true }).order("time", { ascending: true }).order("id", { ascending: true })),
        fetchAllExportRows(() => supabaseAdmin.from("posts").select("id,business_id,title,content,excerpt,author,status,created_at,updated_at,is_platform_post,slug,image_url").eq("business_id", profile.business_id).order("created_at", { ascending: true }).order("id", { ascending: true })),
        fetchAllExportRows(() => supabaseAdmin.from("products").select("id,business_id,name,price,category,status,stock,image_url,description,created_at,updated_at").eq("business_id", profile.business_id).order("created_at", { ascending: true }).order("id", { ascending: true })),
      ]);
      if (businessError || !business) return res.status(404).json({ error: "Business not found" });

      const exportedAt = new Date().toISOString();
      const files: Array<{ name: string; content: string }> = buildPortableWebsiteFiles({
        business,
        websites: publishedWebsites,
        posts,
        products,
        exportedAt,
      });

      files.push({
        name: "bennie-studio-export.json",
        content: JSON.stringify({
          exportVersion: "2.0",
          exportedAt,
          business,
          websites: publishedWebsites,
          posts,
          products,
          crm: { leads, appointments },
        }, null, 2),
      });
      files.push({ name: "crm/leads.json", content: JSON.stringify(leads, null, 2) });
      files.push({ name: "crm/appointments.json", content: JSON.stringify(appointments, null, 2) });
      files.push({
        name: "manifest.json",
        content: JSON.stringify({
          exportVersion: "2.0",
          exportedAt,
          businessId: business.id,
          websiteCount: publishedWebsites.length,
          leadCount: leads.length,
          appointmentCount: appointments.length,
          postCount: posts.length,
          productCount: products.length,
          handoverGraceUntil: business.handover_grace_until || null,
          files: [...files.map((file) => file.name), "manifest.json"],
          reconnectRequired: ["forms", "bookings", "analytics", "consent tooling", "Bennie Studio CRM", "managed automations"],
        }, null, 2),
      });

      const archive = buildWebsiteHandoverTarGz(files);
      await supabaseAdmin
        .from("businesses")
        .update({ last_handover_export_at: exportedAt })
        .eq("id", business.id)
        .then(({ error }: any) => {
          if (error) console.warn("[Website Export] Could not record export timestamp:", error.message);
        });

      const filename = `${sanitizeFileName(business.name || "website")}-website-handover.tar.gz`;
      res.setHeader("Content-Type", "application/gzip");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.status(200).send(archive);
    } catch (error: any) {
      if (["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("[Website Export] Failed:", error);
      return res.status(500).json({ error: "Unable to prepare website handover" });
    }
  });
}
