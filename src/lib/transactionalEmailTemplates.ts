
export type TransactionalTemplate = { subject: string; heading: string; body: string; cta: string };
export const transactionalDefinitions = {
  onboarding: {
    label: "Customer onboarding invitation",
    defaults: { subject: "Your Bennie Studio workspace is ready", heading: "Your workspace is ready", body: "Welcome to Bennie Studio! Your workspace for {{business_name}} is ready. Start onboarding to get set up.", cta: "Start onboarding" },
    variables: ["business_name", "contact_name"],
    notice: "Sign in or create an account using {{email}} to access your workspace.",
  },
  website_review: {
    label: "Website review ready",
    defaults: { subject: "Your website review is ready", heading: "Your website review is ready", body: "Your automated review of {{website}} is ready. View the findings and recommended next steps in your private report.", cta: "View private review" },
    variables: ["website"],
    notice: "Findings may require human validation and do not guarantee results. Anyone with the private link can open it.",
  },
} as const;
export type TransactionalKey = keyof typeof transactionalDefinitions;
export const transactionalKeys = Object.keys(transactionalDefinitions) as TransactionalKey[];
export function isTransactionalKey(value: unknown): value is TransactionalKey {
  return typeof value === "string" && transactionalKeys.some(key => key === value);
}
export function validateTransactionalTemplate(key: TransactionalKey, value: unknown): value is TransactionalTemplate {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const t = value as Record<string, unknown>;
  const limits = {subject:160,heading:120,body:1200,cta:50};
  if (Object.keys(t).length !== 4) return false;
  for (const field of Object.keys(limits) as (keyof TransactionalTemplate)[]) {
    const text = t[field];
    if (typeof text !== "string" || !text.trim() || text.length > limits[field] || /[\x00-\x08\x0b-\x1f\x7f]/.test(text) || (field !== "body" && /\n/.test(text))) return false;
    if (/<[^>]*>|https?:\/\/|www\./i.test(text)) return false;
    const remaining = text.replace(/\{\{([a-z_]+)\}\}/g, (match, name) => {
      return field !== "cta" && (transactionalDefinitions[key].variables as readonly string[]).includes(name) ? "" : match;
    });
    if (/[{}]/.test(remaining)) return false;
  }
  return true;
}
const escape = (value: string) => value.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] || c));
export function renderTransactionalTemplate(key: TransactionalKey, candidate: unknown, context: Record<string,string>, actionUrl: string) {
  const t = validateTransactionalTemplate(key,candidate) ? candidate : transactionalDefinitions[key].defaults;
  const url = new URL(actionUrl);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname))) throw new Error("INVALID_TRANSACTIONAL_ACTION_URL");
  const fill = (s: string) => s.replace(/\{\{([a-z_]+)\}\}/g, (_, name) => {
    const value = context[name];
    if (!value) throw new Error("MISSING_TRANSACTIONAL_VARIABLE");
    return value;
  });
  const subject = fill(t.subject).replace(/[\r\n\x00-\x1f\x7f]/g," ").slice(0,160);
  const heading = fill(t.heading), body = fill(t.body), cta = t.cta, notice = fill(transactionalDefinitions[key].notice);
  const html = '<div style="font-family:Arial,sans-serif;color:#182034;line-height:1.6;max-width:560px;margin:auto;padding:20px"><p style="color:#4f46e5;font-weight:bold">Bennie Studio</p><h1 style="font-size:23px">'+escape(heading)+'</h1><p style="white-space:pre-line">'+escape(body)+'</p><p style="margin:24px 0"><a style="display:inline-block;background:#4f46e5;color:white;text-decoration:none;padding:12px 18px;border-radius:8px" href="'+escape(url.href)+'">'+escape(cta)+'</a></p><p style="font-size:13px;color:#64748b">'+escape(notice)+'</p></div>';
  return { subject, html, text: [heading, body, cta+": "+url.href, notice, "Bennie Studio"].join("\n\n") };
}
export const demoTransactionalContext = { business_name:"Example Services", contact_name:"Alex", email:"alex@example.com", website:"example.com" };
