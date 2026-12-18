import React from "react";
import { safeContactGreeting } from "../../lib/previewLedOutreach";
import { BookOpen, Search, ShieldCheck } from "lucide-react";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

export type EmailTemplate = { id: string; name: string; problem: string; stage: string; subject: string; body: string; note: string };

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "general-introduction", name: "Curiosity introduction", problem: "First contact", stage: "First contact",
    note: "Opens a conversation without requiring a preview or website analysis.",
    subject: "Quick question about {{company}}",
    body: "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "introduction", name: "Curiosity introduction", problem: "First contact", stage: "First contact",
    note: "Opens a conversation without requiring a preview or website analysis.",
    subject: "Quick question about {{company}}",
    body: "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "audit-follow-up", name: "Preview follow-up", problem: "No response", stage: "Contacted",
    note: "Shares the checked website preview. When there is no saved preview, uses the portfolio example.",
    subject: "A website preview for {{company}}",
    body: "Hi {{first_name}},\n\nHere is the website preview idea for {{company}}:\n\n{{preview_url}}\n\nThis is a draft concept, not a live site. What would you change?\n\nBennie\nBennie Studio",
  },
  {
    id: "enquiry", name: "More quotation enquiries", problem: "Quotation journey", stage: "First contact",
    note: "Best when the quote action or form is visibly hard to use.",
    subject: "A question about your quote form",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "portfolio", name: "Turn project views into enquiries", problem: "Portfolio / trust", stage: "First contact",
    note: "Use on actual project-page friction; show an enquiry action next to real work.",
    subject: "An idea for your project pages",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "services", name: "Help visitors choose a service", problem: "Service clarity", stage: "First contact",
    note: "Use only with a verified service/navigation gap.",
    subject: "A change to your service pages",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "mobile", name: "Win more mobile enquiries", problem: "Mobile UX", stage: "First contact",
    note: "Use only after checking the actual mobile contact path.",
    subject: "Your mobile enquiry page",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "no-site", name: "Give customers an official home", problem: "No website", stage: "First contact",
    note: "Use only for a verified directory listing without an official website link.",
    subject: "A website for {{company}}",
    body: "Hi {{first_name}},\n\nI came across {{company}} and noticed {{finding}}.\n\nI'd start with {{recommendation}}.\n\nI run Bennie Studio and handle the build and ongoing updates. Would a homepage concept and indicative price be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "managed", name: "Hand off website upkeep", problem: "Ongoing care", stage: "First contact",
    note: "Use when a verified outdated detail suggests maintenance matters.",
    subject: "Website maintenance for {{company}}",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "booking", name: "Make appointments easier to book", problem: "Booking journey", stage: "First contact",
    note: "Verify the appointment flow before use.",
    subject: "A question about your booking page",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "local", name: "Clarify the areas you serve", problem: "Local service area", stage: "First contact",
    note: "Use only where location coverage is genuinely unclear.",
    subject: "The areas you serve",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "trust", name: "Put proof near the enquiry", problem: "Trust signals", stage: "First contact",
    note: "Use only with verified public reviews, credentials or proof that can be shown.",
    subject: "A thought on your service page",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "pricing-clarity", name: "Make quoting easier", problem: "Pricing clarity", stage: "First contact",
    note: "Use only after confirming confusion in published pricing/scope.",
    subject: "Your quotation process",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "location", name: "Put contact options up front", problem: "Contact details", stage: "First contact",
    note: "Use with a verified issue in contact choices, location or working hours.",
    subject: "Making it easier to reach you",
    body: "Hi {{first_name}},\n\nI was looking at {{company}} and noticed the following: {{finding}}.\n\nOne improvement I'd suggest is: {{recommendation}}.\n\nRather than suggest a full redesign, I can show how that change could look and give you an indicative cost. Would that be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "follow-up", name: "Day 3 — offer the concept", problem: "No response", stage: "Contacted",
    note: "Only when a real first email was sent and follow-up is permitted.",
    subject: "A smaller website update",
    body: "Hi {{first_name}},\n\nOne additional thought after my earlier email: {{recommendation}}.\n\nYou may not need a complete rebuild. Would a written scope and indicative cost by email be useful? No meeting needed.\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "follow-up-last", name: "Day 7 — final specific offer", problem: "No response", stage: "Contacted",
    note: "Last permitted follow-up, then stop if there is no response.",
    subject: "Closing the loop",
    body: "Hi {{first_name}},\n\nI'll leave this with you for now. If website improvements or ongoing website management become a priority, feel free to get in touch. I can outline the options and costs by email.\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop.",
  },
  {
    id: "interested", name: "Interested — move to a scoping call", problem: "Interested prospect", stage: "Replied",
    note: "Use only after a genuine reply and manually replace the exact need.",
    subject: "Let's make this useful for {{company}}",
    body: "Hi {{first_name}},\n\nThanks for getting back to me about [the customer's actual goal].\n\nI'll tailor the design and scope around that. What's the main action you want customers to take?\n\nBennie\nBennie Studio",
  },
  {
    id: "call", name: "Confirmed call — align on outcomes", problem: "Meeting preparation", stage: "Call booked",
    note: "Only after an actual meeting is booked.",
    subject: "One question before our call",
    body: "Hi {{first_name}},\n\nLooking forward to our booked discussion.\n\nIf {{company}} could get more enquiries for just one service, which would you choose? I'll use that to focus our discussion.\n\nBennie\nBennie Studio",
  },
  {
    id: "proposal", name: "Proposal — ask for the decision", problem: "Open proposal", stage: "Proposal sent",
    note: "Only after a genuine proposal has been sent.",
    subject: "Anything holding the project back?",
    body: "Hi {{first_name}},\n\nYou've had the proposal for {{company}}. Is there anything in the scope, timing or price you'd like me to clarify before you decide?\n\nBennie\nBennie Studio",
  },
  {"id": "new-site-planning", "name": "Website under construction", "problem": "Verified unfinished website", "stage": "First contact", "note": "Only after confirming the company explicitly says the website is under construction; use the actual observation.", "subject": "Your new website — {{company}}", "body": "Hi {{first_name}},\n\nI came across your website and noticed the following: {{finding}}.\n\nAre you already working with someone on the new site?\n\nI run Bennie Studio. If you are still exploring options, I can put together a homepage concept and an indicative price, including hosting and ongoing updates.\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop."},
  {"id": "singapore-service", "name": "Singapore service business — specific improvement", "problem": "Verified enquiry improvement", "stage": "First contact", "note": "Only for a verified Singapore service business. Check contact eligibility and the source-backed finding.", "subject": "A website question for {{company}}", "body": "Hi {{first_name}},\n\nI came across {{company}} while researching businesses in Singapore. I noticed the following: {{finding}}.\n\nOne improvement I would suggest is: {{recommendation}}.\n\nI run Bennie Studio. Would you like a suggested layout and indicative cost for the improvement?\n\nBennie\nBennie Studio\n\nIf this isn't relevant or you prefer not to hear from me again, just reply and I will stop."},

];


const DEFAULT_EMAIL_RECOMMENDATIONS: Record<string, string> = {
  "enquiry": "Make the main Request a Quote action visible at the top of the page and repeat it after the service details",
  "portfolio": "Place a clear enquiry button beside each relevant project, with the service delivered and a genuine outcome",
  "services": "Group services by customer need and place a clear quotation action beside each option",
  "mobile": "Make the main contact or booking action easy to tap near the top of the mobile page",
  "no-site": "Create a clear services page with real business details, customer proof and a prominent quote or contact button",
  "managed": "Update the affected information and make one person responsible for keeping service and contact details current",
  "booking": "Put the booking action beside each service and make it easily reachable on mobile",
  "local": "List the actual towns or areas served beside the relevant service and enquiry information",
  "trust": "Place genuine customer reviews or verified credentials beside the main service and enquiry section",
  "pricing-clarity": "Clarify what each option includes and put a Request a Quote action beside the service",
  "location": "Show the correct phone or WhatsApp action near the top and on every relevant service page",
  "follow-up": "Make the next enquiry action clearer beside the services and contact information",
  "follow-up-last": "Make the contact or quotation action easier to find on the page"
};

function safeDesignPreviewUrl(prospect: any) {
  const raw=String(prospect?.design_preview_url||"").trim();
  try { const url=new URL(raw); if(url.protocol!=="https:"||url.origin!=="https://app.bennietay.com"||url.username||url.password||url.hash)return ""; return /^\/preview\/prospect\/[A-Za-z0-9_-]{8,160}$/.test(url.pathname)||/^\/p\/s_[A-Za-z0-9_-]{20}$/.test(url.pathname)?url.toString():""; } catch { return ""; }
}

export function buildEmailTemplateDraft(id: string, prospect: any, finding: string, confirmedRecommendation = "") {
  const template = EMAIL_TEMPLATES.find((item) => item.id === id) || EMAIL_TEMPLATES[0];
  const company = String(prospect?.name || "[business name]").trim();
  const contactName = String(prospect?.contact_first_name || prospect?.contact_name || "").trim().split(/\s+/)[0];
  const observation = finding.trim().length >= 10 ? finding.trim().replace(/\.$/, "") : "[add a specific, verified page or listing observation]";
  const recommendation = confirmedRecommendation.trim().length >= 10 ? confirmedRecommendation.trim().replace(/[.!?]$/, "") : DEFAULT_EMAIL_RECOMMENDATIONS[template.id] || DEFAULT_EMAIL_RECOMMENDATIONS.enquiry;
  const fill = (value: string) => value
    .replace(/\{\{company\}\}/g, company)
    .replace(/\{\{first_name\}\}/g, safeContactGreeting(contactName, company))
    .replace(/\{\{finding\}\}/g, observation)
    .replace(/\{\{recommendation\}\}/g, recommendation)
    .replace(/\{\{review_url\}\}/g, "https://app.bennietay.com/portfolio")
    .replace(/\{\{preview_url\}\}/g, safeDesignPreviewUrl(prospect) || "https://app.bennietay.com/portfolio");
  const market = String(prospect?.location || "");
  const isSG = /(^|[,\s])(?:SG|Singapore)(?=$|[,\s])/i.test(market);
  const subject = fill(template.subject);
  const body = fill(template.body);
  // Do not silently append an audit link to a first-touch email that asks permission to share it.
  // Operators can add a recipient-safe audit link manually when it matches the chosen CTA.
  return "Subject: " + (isSG && template.stage === "First contact" ? "<ADV> " : "") + subject + "\n\n" + body;
}
export function recommendedTemplateId(status: string) {
  if (status === "replied") return "interested";
  if (status === "call_booked") return "call";
  if (status === "contacted") return "audit-follow-up";
  return "introduction";
}
export function hasUnresolvedEmailPlaceholders(body: string) {
  return /\[[^\]\n]{3,}\]|\{\{[^}]+\}\}/.test(body);
}
export function EmailTemplateHub({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  const [search, setSearch] = React.useState("");
  const [problem, setProblem] = React.useState("all");
  const [stage, setStage] = React.useState("all");
  const stages = [...new Set(EMAIL_TEMPLATES.map((t) => t.stage))];
  const problems = [...new Set(EMAIL_TEMPLATES.map((t) => t.problem))];
  const visible = EMAIL_TEMPLATES.filter((t) =>
    (stage === "all" || t.stage === stage) && (problem === "all" || t.problem === problem) &&
    [t.name,t.note,t.problem].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <section aria-label="Email template hub" className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-700"><BookOpen className="h-4 w-4" /> Email Template Hub</p>
        <h2 className="mt-2 text-2xl font-bold text-slate-950">Messages by problem and buyer stage</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">Use only for requested reviews, verified inbound conversations or recipients with documented marketing opt-in. Start with one verified observation and one clear question.</p></div>
      <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700"><ShieldCheck className="h-4 w-4" /> Human reviewed</span>
    </div>
    <div className="mt-5 grid gap-3 md:grid-cols-[1.2fr_1fr_1fr]">
      <label className="relative"><span className="sr-only">Search email templates</span><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search buyer problem" className="rounded-xl bg-white pl-9" /></label>
      <Select value={stage} onValueChange={setStage}><SelectTrigger aria-label="Filter by buyer stage" className="rounded-xl bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All stages</SelectItem>{stages.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
      <Select value={problem} onValueChange={setProblem}><SelectTrigger aria-label="Filter by customer problem" className="rounded-xl bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All problems</SelectItem>{problems.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select>
    </div>
    <div className="mt-4 grid max-h-[370px] gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
      {visible.map((t) => <button key={t.id} type="button" onClick={() => onSelect(t.id)} aria-pressed={selectedId === t.id} className={`rounded-2xl border p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 ${selectedId === t.id ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-300"}`}>
        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">{t.stage} · {t.problem}</p>
        <h3 className="mt-2 text-sm font-bold text-slate-950">{t.name}</h3>
        <p className="mt-2 text-xs leading-5 text-slate-600">{t.note}</p>
        <p className="mt-3 text-xs font-bold text-indigo-700">{selectedId === t.id ? "Selected for draft" : "Apply to draft →"}</p>
      </button>)}
      {!visible.length && <p className="text-sm text-slate-500">No matching templates.</p>}
    </div>
    <p className="mt-4 text-xs leading-5 text-slate-600">All [bracketed details] must be replaced with verified specifics. Check the recipient's market, eligibility and opt-out state. This tool does not trigger mass sends.</p>
  </section>;
}
