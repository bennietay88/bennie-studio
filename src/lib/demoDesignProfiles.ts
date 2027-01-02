export const DEMO_DESIGN_PROFILES: Record<string,{layout:string;type:string;services:string}> = {
 "dental-clinic":{layout:"clinical",type:"clean",services:"columns"},
 "renovation-contractor":{layout:"architectural",type:"editorial",services:"rows"},
 "professional-advisory":{layout:"editorial",type:"editorial",services:"rows"},
 "tuition-centre":{layout:"community",type:"friendly",services:"columns"},
 "beauty-wellness":{layout:"immersive",type:"luxury",services:"menu"},
 "accounting-firm":{layout:"authority",type:"clean",services:"rows"},
 "physiotherapy-clinic":{layout:"care",type:"clean",services:"columns"},
 "real-estate-agency":{layout:"panorama",type:"luxury",services:"menu"},
 "cleaning-service":{layout:"utility",type:"friendly",services:"rows"},
 "hvac-specialist":{layout:"industrial",type:"bold",services:"rows"},
 "landscape-design":{layout:"landscape",type:"editorial",services:"menu"},
 "business-consulting":{layout:"strategy",type:"clean",services:"rows"},
 "interior-design":{layout:"gallery",type:"luxury",services:"menu"},
 "auto-detailing":{layout:"cinematic",type:"bold",services:"rows"},
 "fitness-coaching":{layout:"athletic",type:"bold",services:"columns"},
 "photography-studio":{layout:"portfolio",type:"luxury",services:"menu"},
 "pet-wellness":{layout:"playful",type:"friendly",services:"columns"},
 "event-planning":{layout:"celebration",type:"luxury",services:"menu"},
};
export function demoDesign(slug:string){return DEMO_DESIGN_PROFILES[slug]||{layout:"clinical",type:"clean",services:"columns"};}
function luminance(hex:string){
 const value=hex.replace(/^#/,"");
 const channels=[0,2,4].map(i=>parseInt(value.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
 return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
}
export function contrastRatio(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function readableInk(surface:string,preferred:string){
 if(/^#[0-9a-f]{6}$/i.test(surface)&&/^#[0-9a-f]{6}$/i.test(preferred)&&contrastRatio(surface,preferred)>=4.5)return preferred;
 if(!/^#[0-9a-f]{6}$/i.test(surface))return "#ffffff";
 return contrastRatio(surface,"#ffffff")>=contrastRatio(surface,"#111111")?"#ffffff":"#111111";
}

const NAVIGATION_LABELS: Record<string,readonly [string,string,string]> = {
  "dental-clinic": [
    "Treatments",
    "Patient care",
    "Appointments"
  ],
  "renovation-contractor": [
    "Projects & services",
    "Our approach",
    "Project brief"
  ],
  "professional-advisory": [
    "Expertise",
    "Our approach",
    "Consultation"
  ],
  "tuition-centre": [
    "Programmes",
    "Learning approach",
    "Trial enquiry"
  ],
  "beauty-wellness": [
    "Treatment menu",
    "Our philosophy",
    "Booking enquiry"
  ],
  "accounting-firm": [
    "Accounting services",
    "Our approach",
    "Consultation"
  ],
  "physiotherapy-clinic": [
    "Recovery services",
    "Our approach",
    "Assessment enquiry"
  ],
  "real-estate-agency": [
    "Property discovery",
    "Our approach",
    "Viewing enquiry"
  ],
  "cleaning-service": [
    "Cleaning options",
    "How we work",
    "Get a quote"
  ],
  "hvac-specialist": [
    "Technical services",
    "Our approach",
    "Service request"
  ],
  "landscape-design": [
    "Garden services",
    "Design approach",
    "Garden brief"
  ],
  "business-consulting": [
    "Consulting services",
    "Our framework",
    "Discuss a challenge"
  ],
  "interior-design": [
    "Design services",
    "Studio approach",
    "Project brief"
  ],
  "auto-detailing": [
    "Detailing services",
    "Our process",
    "Detailing enquiry"
  ],
  "fitness-coaching": [
    "Training programmes",
    "Training approach",
    "Trial enquiry"
  ],
  "photography-studio": [
    "Sessions",
    "Studio approach",
    "Session enquiry"
  ],
  "pet-wellness": [
    "Care services",
    "Our approach",
    "Care enquiry"
  ],
  "event-planning": [
    "Event services",
    "Our philosophy",
    "Event brief"
  ]
};
export type DemoPage = "home" | "services" | "work" | "process" | "about" | "faq" | "contact";

const EXTENDED_NAVIGATION_LABELS: Record<string, { work: string; process: string; faq: string }> = {
  "dental-clinic": { work: "Patient pathways", process: "Your first visit", faq: "Patient FAQs" },
  "renovation-contractor": { work: "Project types", process: "How we work", faq: "Project FAQs" },
  "professional-advisory": { work: "Focus areas", process: "Our method", faq: "Common questions" },
  "tuition-centre": { work: "Study pathways", process: "Learning journey", faq: "Parent guide" },
  "beauty-wellness": { work: "Treatment edit", process: "Your visit", faq: "Treatment FAQs" },
  "accounting-firm": { work: "Areas of support", process: "How we work", faq: "Business FAQs" },
  "physiotherapy-clinic": { work: "Care pathways", process: "Your first visit", faq: "Patient FAQs" },
  "real-estate-agency": { work: "Neighbourhoods", process: "Finding a home", faq: "Buyer guide" },
  "cleaning-service": { work: "Service examples", process: "How it works", faq: "Service FAQs" },
  "hvac-specialist": { work: "Project types", process: "Service process", faq: "Technical FAQs" },
  "landscape-design": { work: "Garden ideas", process: "Design journey", faq: "Garden FAQs" },
  "business-consulting": { work: "Focus areas", process: "Decision process", faq: "Advisory FAQs" },
  "interior-design": { work: "Selected spaces", process: "Design journey", faq: "Project FAQs" },
  "auto-detailing": { work: "Finish options", process: "Workshop process", faq: "Detailing FAQs" },
  "fitness-coaching": { work: "Programmes", process: "Training journey", faq: "Member FAQs" },
  "photography-studio": { work: "Portfolio index", process: "Your session", faq: "Session FAQs" },
  "pet-wellness": { work: "Care guide", process: "A first visit", faq: "Care FAQs" },
  "event-planning": { work: "Celebrations", process: "Planning journey", faq: "Event FAQs" },
};

export function demoNavigation(slug: string, page: DemoPage): string {
  if (page === "home") return "Home";
  const extra = EXTENDED_NAVIGATION_LABELS[slug];
  if (page === "work" || page === "process" || page === "faq") return extra?.[page] || ({ work: "Examples", process: "How it works", faq: "FAQs" } as const)[page];
  const labels = NAVIGATION_LABELS[slug];
  return labels?.[page === "services" ? 0 : page === "about" ? 1 : 2] || page[0].toUpperCase() + page.slice(1);
}
