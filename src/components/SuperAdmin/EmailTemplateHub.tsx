import React from "react";
import { BookOpen, Search, ShieldCheck } from "lucide-react";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

export type EmailTemplate = { id: string; name: string; problem: string; stage: string; subject: string; body: string; note: string };

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "general-introduction", name: "General service introduction", problem: "Website could not be reviewed", stage: "First contact",
    note: "Use when the website is unavailable or a review could not be prepared. This draft does not claim to have reviewed the site.",
    subject: "Could customers find you in 10 seconds?",
    body: "Hi {{first_name}},\n\nA quick test for {{company}}: see whether someone can find your services, proof of your work and contact details in 10 seconds.\n\nWant me to mock up a clickable page for {{company}}, free?\n\nBennie\nBennie Studio",
  },
  {
    id: "introduction", name: "Verified website insight", problem: "Specific enquiry improvement", stage: "First contact",
    note: "Only send to an opted-in contact. Include one checked observation and ask one easy reply question.",
    subject: "A small change to {{company}}'s site",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nHere's where I'd start: {{recommendation}}.\n\nRather than explain it in an email, can I show you a free before-and-after mock-up?\n\nBennie\nBennie Studio",
  },
  {
    id: "audit-follow-up", name: "Day 3 — share the website review", problem: "No response", stage: "Contacted",
    note: "A separate follow-up with the prepared website audit, scheduled three days after the introduction.",
    subject: "Your review: where I'd start",
    body: "Hi {{first_name}},\n\nHere's the website review for {{company}}:\n\n{{review_url}}\n\nI'd start with the simplest useful improvement. Want me to sketch what it could look like?\n\nBennie\nBennie Studio",
  },
  {
    id: "enquiry", name: "More quotation enquiries", problem: "Quotation journey", stage: "First contact",
    note: "Best when the quote action or form is visibly hard to use.",
    subject: "From browsing to requesting a quote",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nOne change I'd make: {{recommendation}}.\n\nWant me to show what that looks like, free?\n\nBennie\nBennie Studio",
  },
  {
    id: "portfolio", name: "Turn project views into enquiries", problem: "Portfolio / trust", stage: "First contact",
    note: "Use on actual project-page friction; show an enquiry action next to real work.",
    subject: "Make your best work do more",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd try this: {{recommendation}}.\n\nCan I sketch a page that lets customers see the work and take the next step?\n\nBennie\nBennie Studio",
  },
  {
    id: "services", name: "Help visitors choose a service", problem: "Service clarity", stage: "First contact",
    note: "Use only with a verified service/navigation gap.",
    subject: "Which service should I choose?",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd start here: {{recommendation}}.\n\nWant me to show how a customer could find the right service faster?\n\nBennie\nBennie Studio",
  },
  {
    id: "mobile", name: "Win more mobile enquiries", problem: "Mobile UX", stage: "First contact",
    note: "Use only after checking the actual mobile contact path.",
    subject: "Try this on your phone",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd try this: {{recommendation}}.\n\nWant a free mobile mock-up so you can see the difference?\n\nBennie\nBennie Studio",
  },
  {
    id: "no-site", name: "Give customers an official home", problem: "No website", stage: "First contact",
    note: "Use only for a verified directory listing without an official website link.",
    subject: "A link you can send to every referral",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nA starting point: {{recommendation}}.\n\nWant me to sketch a clickable page for {{company}}, free?\n\nBennie\nBennie Studio",
  },
  {
    id: "managed", name: "Hand off website upkeep", problem: "Ongoing care", stage: "First contact",
    note: "Use when a verified outdated detail suggests maintenance matters.",
    subject: "One less website chore",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd start with: {{recommendation}}.\n\nWe can handle the changes and agreed updates for you. Want a simple scope and price?\n\nBennie\nBennie Studio",
  },
  {
    id: "booking", name: "Make appointments easier to book", problem: "Booking journey", stage: "First contact",
    note: "Verify the appointment flow before use.",
    subject: "One less step to an appointment",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd try this: {{recommendation}}.\n\nCan I show you a shorter route to an appointment enquiry in a free mock-up?\n\nBennie\nBennie Studio",
  },
  {
    id: "local", name: "Clarify the areas you serve", problem: "Local service area", stage: "First contact",
    note: "Use only where location coverage is genuinely unclear.",
    subject: "Do you cover my area?",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nHere's what I'd change: {{recommendation}}.\n\nWant me to show how visitors could find that answer before contacting you?\n\nBennie\nBennie Studio",
  },
  {
    id: "trust", name: "Put proof near the enquiry", problem: "Trust signals", stage: "First contact",
    note: "Use only with verified public reviews, credentials or proof that can be shown.",
    subject: "Before someone requests a quote",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd start with: {{recommendation}}.\n\nWant a free sketch showing how your existing proof could help customers decide?\n\nBennie\nBennie Studio",
  },
  {
    id: "pricing-clarity", name: "Make quoting easier", problem: "Pricing clarity", stage: "First contact",
    note: "Use only after confirming confusion in published pricing/scope.",
    subject: "Help customers ask for the right quote",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd try this: {{recommendation}}.\n\nCan I show you a clearer way to present that information?\n\nBennie\nBennie Studio",
  },
  {
    id: "location", name: "Put contact options up front", problem: "Contact details", stage: "First contact",
    note: "Use with a verified issue in contact choices, location or working hours.",
    subject: "Can customers reach you in one tap?",
    body: "Hi {{first_name}},\n\nFor {{company}}, here's the finding: {{finding}}.\n\nI'd start with: {{recommendation}}.\n\nWant to see a free mobile mock-up with the contact action up front?\n\nBennie\nBennie Studio",
  },
  {
    id: "follow-up", name: "Day 3 — offer the concept", problem: "No response", stage: "Contacted",
    note: "Only when a real first email was sent and follow-up is permitted.",
    subject: "Rather than just describe it",
    body: "Hi {{first_name}},\n\n{{finding}}.\n\nOne change I'd make: {{recommendation}}.\n\nWant me to show a clickable before-and-after design instead?\n\nBennie\nBennie Studio",
  },
  {
    id: "follow-up-last", name: "Day 7 — final specific offer", problem: "No response", stage: "Contacted",
    note: "Last permitted follow-up, then stop if there is no response.",
    subject: "Should I leave this here?",
    body: "Hi {{first_name}},\n\nI'll close the loop. If {{finding}} is something you'd like to address, the change I'd suggest is: {{recommendation}}.\n\nHappy to help when the timing is right.\n\nBennie\nBennie Studio",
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

export function buildEmailTemplateDraft(id: string, prospect: any, finding: string, confirmedRecommendation = "") {
  const template = EMAIL_TEMPLATES.find((item) => item.id === id) || EMAIL_TEMPLATES[0];
  const company = String(prospect?.name || "[business name]").trim();
  const contactName = String(prospect?.contact_first_name || prospect?.contact_name || "").trim().split(/\s+/)[0];
  const observation = finding.trim().length >= 10 ? finding.trim().replace(/\.$/, "") : "[add a specific, verified page or listing observation]";
  const recommendation = confirmedRecommendation.trim().length >= 10 ? confirmedRecommendation.trim().replace(/[.!?]$/, "") : DEFAULT_EMAIL_RECOMMENDATIONS[template.id] || DEFAULT_EMAIL_RECOMMENDATIONS.enquiry;
  const fill = (value: string) => value
    .replace(/\{\{company\}\}/g, company)
    .replace(/\{\{first_name\}\}/g, contactName || `${company} team`)
    .replace(/\{\{finding\}\}/g, observation)
    .replace(/\{\{recommendation\}\}/g, recommendation)
    .replace(/\{\{review_url\}\}/g, String(prospect?.review_url || prospect?.preview_url || "[prepared website review link]"));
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
