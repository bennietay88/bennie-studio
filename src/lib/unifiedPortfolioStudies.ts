// Imported from portfolio-bennietay production d39915b59a05be27dac918d7baa7dea6838a8d77.
// Legacy preview routes remain on portfolio.bennietay.com until renderer parity.
/**
 * The twenty curated studies are self-authored design concepts, NOT customer
 * commissions. A verified client project must come from the approved CMS
 * collection and is displayed separately. Do not use this list as testimonials.
 */
export type WorkCategory =
  | "Interiors" | "Professional" | "Healthcare" | "Hospitality"
  | "Education" | "Commerce" | "Technology" | "Local Services";
export type DesignProfile = "editorial" | "authority" | "organic" | "modern" | "bold";
export interface WorkSample {
  id: string;
  title: string;
  industry: string;
  category: WorkCategory;
  description: string;
  href: string;
  brand?: string;
  eyebrow?: string;
  headline?: string;
  intro?: string;
  image?: string;
  palette?: string;
  profile?: DesignProfile;
  services?: [string, string, string];
  action?: string;
  challenge?: string;
  approach?: string;
  proofPlan?: string;
}
const study=(item: Omit<WorkSample,"href">): WorkSample=>({
  ...item, href:"/portfolio/studies/"+item.id
});
export const WORK_SAMPLES: WorkSample[] = [
  {
    id:"renovation-consultation-funnel", title:"Renovation & interiors", industry:"Residential design",
    category:"Interiors", description:"An architectural portfolio that links project storytelling to a qualified design consultation.",
    href:"/commercial-demos/renovation-consultation-funnel", image:"https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=82",
    challenge:"Make beautiful project photography explain the service, process and expected next step.",
    approach:"Editorial project stories, budget-fit guidance and consultation routing.",
    proofPlan:"Use approved completed-project imagery and documented project scope.",
    brand:"FORM / HOME",eyebrow:"RENOVATION & INTERIORS",headline:"Make room for the life you want.",
    intro:"A project-led experience that pairs considered interiors with a clear, qualified route into a design conversation.",
    palette:"sand",profile:"editorial",services:["Project galleries","Design process","Consultation qualification"],action:"Book a design consultation"
  },
  {
    id:"professional-service-consultation-funnel", title:"Professional advisory", industry:"Consulting & advice",
    category:"Professional", description:"An assured consulting experience shaped around specialist expertise and accessible conversations.",
    href:"/commercial-demos/professional-service-consultation-funnel", image:"https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=82",
    challenge:"Explain specialist expertise without overwhelming prospective clients.",
    approach:"Executive-level positioning, service navigation and contextual enquiry prompts.",
    proofPlan:"Display verified adviser qualifications and consented advisory examples.",
    brand:"CLEAR / COUNSEL",eyebrow:"SPECIALIST PROFESSIONAL ADVICE",headline:"Good advice starts with clarity.",
    intro:"A direct, reassuring way to understand specialist expertise, choose the right service and begin a useful conversation.",
    palette:"navy",profile:"authority",services:["Advisory areas","Expert profiles","Consultation request"],action:"Arrange an advisory call"
  },
  {
    id:"clinic-booking-funnel", title:"Clinic & dental", industry:"Health & patient care",
    category:"Healthcare", description:"A calm, patient-first dental experience pairing treatment discovery with appointment guidance.",
    href:"/commercial-demos/clinic-booking-funnel", image:"https://images.unsplash.com/photo-1606811971618-4486d14f3f99?auto=format&fit=crop&w=1400&q=82",
    challenge:"Reduce uncertainty about treatments, practitioners and arranging a visit.",
    approach:"Accessible treatment categories, clinic information and a clearly staged booking path.",
    proofPlan:"Confirm actual practitioner credentials, treatments and clinic information before publication.",
    brand:"CLINIC / CARE",eyebrow:"DENTAL CARE & PATIENT GUIDANCE",headline:"Care that feels clear from the first visit.",
    intro:"A calm, accessible route through treatment information, practitioner trust and the practical details of arranging a visit.",
    palette:"sage",profile:"organic",services:["Treatment pathways","Practitioner information","Appointment guidance"],action:"Plan a first visit"
  },
  study({
    id:"form-and-field-architecture", title:"Form & Field", industry:"Architecture studio",category:"Interiors",
    description:"A restrained architectural study built around the spaces, materials and thinking behind the work.",
    brand:"FORM / FIELD",eyebrow:"ARCHITECTURE & PLACE",headline:"Where form meets living.",
    intro:"Places designed with intention. A thoughtful balance of structure, light and everyday life.",
    image:"https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82",
    palette:"stone",profile:"editorial",services:["Residential architecture","Spatial planning","Concept design"],
    action:"Explore our practice",challenge:"Make architectural expertise understandable without losing visual sophistication.",
    approach:"Large-format imagery, fewer competing elements and narrative-led project exploration.",
    proofPlan:"Show actual project photography, professional registration and client-approved documentation."
  }),
  study({
    id:"ledgerline-advisory",title:"Ledgerline Advisory",industry:"Accounting & tax",category:"Professional",
    description:"A precise, credible corporate experience prioritising service clarity and qualified enquiries.",
    brand:"LEDGERLINE",eyebrow:"BUSINESS FINANCE & TAX",headline:"Clarity for the numbers that matter.",
    intro:"Sound judgement, practical tax advice and a clearer view of your business decisions.",
    image:"https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1400&q=82",
    palette:"navy",profile:"authority",services:["Corporate tax","Accounting services","Advisory"],
    action:"Discuss your business",challenge:"Explain complex professional services to busy founders in simple language.",
    approach:"Service routing by business need, practitioner proof and a concise consultation journey.",
    proofPlan:"Show verified firm registration, adviser experience and approved references."
  }),
  study({
    id:"solace-physiotherapy",title:"Solace Physio",industry:"Physiotherapy",category:"Healthcare",
    description:"A supportive healthcare concept with clear treatment guidance and accessible appointments.",
    brand:"solace.",eyebrow:"PHYSIOTHERAPY & RECOVERY",headline:"Move better. Feel more yourself.",
    intro:"Thoughtful, individual care for recovery, mobility and everyday movement.",
    image:"https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=1400&q=82",
    palette:"sage",profile:"organic",services:["Initial assessment","Sports recovery","Mobility care"],
    action:"Plan your first visit",challenge:"Make treatment information less intimidating without making clinical claims.",
    approach:"Clear care categories, appointment expectations and accessible mobile actions.",
    proofPlan:"Validate clinician registration, service descriptions, accessibility and patient consent."
  }),
  study({
    id:"citrine-neighbourhood-cafe",title:"Citrine Café",industry:"Café & food",category:"Hospitality",
    description:"A warm neighbourhood café experience shaped around a memorable menu and visiting details.",
    brand:"CITRINE",eyebrow:"COFFEE • FOOD • COMPANY",headline:"Your favourite little pause.",
    intro:"Good coffee, fresh food and a welcoming place to stay a little longer.",
    image:"https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1400&q=82",
    palette:"terracotta",profile:"editorial",services:["Daily coffee","Seasonal kitchen","Visit the café"],
    action:"Discover the menu",challenge:"Turn discovery and social browsing into a confident in-person visit.",
    approach:"Menu-first navigation, atmosphere and visible location information.",
    proofPlan:"Publish only current menu pricing, real opening hours and venue photography."
  }),
  study({
    id:"northstar-learning-academy",title:"Northstar Academy",industry:"Education & tuition",category:"Education",
    description:"A confident learning-centre concept helping families find suitable programmes and trial sessions.",
    brand:"NORTHSTAR",eyebrow:"LEARNING WITH DIRECTION",headline:"Curiosity has a place to grow.",
    intro:"Supporting stronger foundations through thoughtful teaching and approachable guidance.",
    image:"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1400&q=82",
    palette:"cobalt",profile:"modern",services:["Primary programmes","Enrichment","Trial classes"],
    action:"Find a programme",challenge:"Help parents quickly compare age groups, subjects, location and schedules.",
    approach:"Programme filters, teacher information and low-friction trial enquiries.",
    proofPlan:"Verify teachers, curriculum alignment, age groups and class schedules."
  }),
  study({
    id:"kinfolk-property-group",title:"Kinfolk Property",industry:"Real estate",category:"Commerce",
    description:"A boutique property experience placing considered listings and expert local guidance first.",
    brand:"KIN / FOLK",eyebrow:"BETTER PLACES TO BELONG",headline:"Find where life feels right.",
    intro:"Beautifully considered spaces, honest local insight and a calmer way to find home.",
    image:"https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=82",
    palette:"sand",profile:"editorial",services:["Featured homes","Neighbourhoods","Buyer guidance"],
    action:"Explore homes",challenge:"Make property selection usable and reduce unqualified viewing requests.",
    approach:"Well-organised listings, location context and convenient viewing enquiries.",
    proofPlan:"Use authorized listing details, accurate availability and verified agent information."
  }),
  study({
    id:"arcana-creative-agency",title:"Arcana Creative",industry:"Brand & design studio",category:"Technology",
    description:"An expressive creative-agency concept with a distinct visual voice and outcome-led work.",
    brand:"ARCANA®",eyebrow:"INDEPENDENT CREATIVE PRACTICE",headline:"Make a little noise. Mean every word.",
    intro:"Bold ideas, considered strategy and design that gives brands a recognizable point of view.",
    image:"https://images.unsplash.com/photo-1545235617-9465d2a55698?auto=format&fit=crop&w=1400&q=82",
    palette:"electric",profile:"bold",services:["Brand strategy","Digital identity","Campaign concepts"],
    action:"Start something",challenge:"Demonstrate creative range without making the site inaccessible or confusing.",
    approach:"Expressive typography, purposeful contrast and project-led navigation.",
    proofPlan:"Use permissioned work samples and accurately attributed project contributions."
  }),
  study({
    id:"aurelia-skin-studio",title:"Aurelia Skin",industry:"Beauty & wellness",category:"Healthcare",
    description:"An elegant skincare study pairing a softer aesthetic with transparent consultation information.",
    brand:"AURELIA",eyebrow:"SKIN • WELLNESS • CARE",headline:"A little closer to your best self.",
    intro:"Considered skincare journeys and guidance grounded in individual care.",
    image:"https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1400&q=82",
    palette:"blush",profile:"organic",services:["Skin consultations","Facial treatments","Aftercare guidance"],
    action:"Discover our approach",challenge:"Build trust in wellness services without invented results or medical claims.",
    approach:"Treatment clarity, authentic practitioner bios and private consultation paths.",
    proofPlan:"Check provider credentials, realistic treatment descriptions and approved imagery."
  }),
  study({
    id:"harbor-law-partners",title:"Harbor Law",industry:"Legal practice",category:"Professional",
    description:"A considered legal-practice website designed to communicate expertise and discreet next steps.",
    brand:"HARBOR / LAW",eyebrow:"INDEPENDENT LEGAL COUNSEL",headline:"Trusted advice for decisive moments.",
    intro:"Clear guidance across complex business matters, delivered with care and purpose.",
    image:"https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1400&q=82",
    palette:"ink",profile:"authority",services:["Corporate matters","Dispute resolution","Legal guidance"],
    action:"Explore our expertise",challenge:"Communicate specialisms in a highly regulated profession.",
    approach:"Practice-focused information, verified lawyer credentials and direct contact.",
    proofPlan:"Respect jurisdiction-specific legal-advertising rules and validated credentials."
  }),
  study({
    id:"the-willow-house",title:"The Willow House",industry:"Boutique accommodation",category:"Hospitality",
    description:"A relaxed destination-led hospitality experience that clarifies rooms, amenities and booking details.",
    brand:"THE WILLOW HOUSE",eyebrow:"SLOW DAYS, GOOD STAYS",headline:"Stay for the feeling.",
    intro:"A quiet place to gather your thoughts, discover a new neighbourhood and feel at home.",
    image:"https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1400&q=82",
    palette:"olive",profile:"editorial",services:["Our rooms","Neighbourhood guide","Plan a stay"],
    action:"Explore your stay",challenge:"Help travellers understand the atmosphere and book without uncertainty.",
    approach:"Immersive photography, room comparisons and practical stay information.",
    proofPlan:"Verify booking integrations, availability, property imagery and amenities."
  }),
  study({
    id:"forge-industrial-solutions",title:"Forge Industrial",industry:"Industrial B2B",category:"Professional",
    description:"A confident industrial-services direction that makes technical capabilities easy to evaluate.",
    brand:"FORGE / INDUSTRIAL",eyebrow:"ENGINEERING & DELIVERY",headline:"Built to perform under pressure.",
    intro:"Practical engineering support for complex works and demanding operations.",
    image:"https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1400&q=82",
    palette:"graphite",profile:"bold",services:["Fabrication","Project delivery","Technical support"],
    action:"Discuss a requirement",challenge:"Explain capabilities and qualification requirements to procurement teams.",
    approach:"Technical service architecture, scope-led enquiries and project-specific evidence.",
    proofPlan:"Validate certifications, safety standards and permitted project references."
  }),
  study({
    id:"bloom-and-root-florist",title:"Bloom & Root",industry:"Florist & gifting",category:"Commerce",
    description:"A tactile floral storefront concept built around gifting occasions and simple discovery.",
    brand:"BLOOM & ROOT",eyebrow:"FLOWERS WITH FEELING",headline:"Something lovely, just because.",
    intro:"Seasonal flowers, carefully composed for people, places and moments worth remembering.",
    image:"https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=1400&q=82",
    palette:"petal",profile:"organic",services:["Signature bouquets","Occasions","Delivery guidance"],
    action:"Find a bouquet",challenge:"Make browsing by occasion effortless and communicate delivery information.",
    approach:"Product-led navigation, natural image crops and clear fulfilment details.",
    proofPlan:"Accurate product photography, current price and delivery windows."
  }),
  study({
    id:"peak-performance-studio",title:"Peak Movement",industry:"Fitness & training",category:"Local Services",
    description:"A bold local fitness direction with approachable training options and a simple trial journey.",
    brand:"PEAK / MOVEMENT",eyebrow:"TRAIN WITH PURPOSE",headline:"Build your kind of strong.",
    intro:"Coaching for real life, steady progress and a better relationship with movement.",
    image:"https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1400&q=82",
    palette:"lime",profile:"bold",services:["Personal coaching","Group sessions","First visit"],
    action:"Explore training",challenge:"Help new members choose the right programme before asking them to join.",
    approach:"Programme explanation, confidence-building proof and trial booking.",
    proofPlan:"Confirm real coaching qualifications, class calendars and prices."
  }),
  study({
    id:"vaultcloud-saas",title:"Vaultcloud",industry:"SaaS platform",category:"Technology",
    description:"A modern SaaS product site that translates complex software into use cases and a clear trial.",
    brand:"VAULTCLOUD",eyebrow:"A CLEARER WAY TO WORK",headline:"Make every workflow feel lighter.",
    intro:"One thoughtful workspace for teams that need less friction and more momentum.",
    image:"https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1400&q=82",
    palette:"indigo",profile:"modern",services:["Platform overview","Use cases","Request a demo"],
    action:"Explore the platform",challenge:"Communicate differentiated product value without a wall of features.",
    approach:"Use-case storytelling, product screens and clear evaluation steps.",
    proofPlan:"Only publish real features, validated integrations and approved performance data."
  }),
  study({
    id:"copperline-automotive",title:"Copperline Auto",industry:"Automotive services",category:"Local Services",
    description:"A sharp automotive-service concept designed around trust, clear maintenance options and bookings.",
    brand:"COPPERLINE",eyebrow:"AUTOMOTIVE CARE, REDEFINED",headline:"Look after the drive.",
    intro:"Carefully considered servicing from routine maintenance through specialist attention.",
    image:"https://images.unsplash.com/photo-1486496572940-2bb2341fdbdf?auto=format&fit=crop&w=1400&q=82",
    palette:"copper",profile:"authority",services:["Vehicle servicing","Inspections","Book a visit"],
    action:"Plan a service",challenge:"Help owners choose reliable service without hidden pricing confusion.",
    approach:"Service categories, booking convenience and verified workshop credentials.",
    proofPlan:"Show real service coverage, operating hours and authorized reviews."
  }),
  study({
    id:"little-makers-lab",title:"Little Makers Lab",industry:"Creative enrichment",category:"Education",
    description:"A playful but structured enrichment concept designed for parents comparing workshops.",
    brand:"LITTLE MAKERS",eyebrow:"BRAVE IDEAS START SMALL",headline:"Big ideas begin with play.",
    intro:"Hands-on workshops that help young minds explore, invent and create with confidence.",
    image:"https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=1400&q=82",
    palette:"sunny",profile:"modern",services:["Weekend workshops","Creative camps","Parent guide"],
    action:"Explore classes",challenge:"Communicate age fit, learning outcomes and practical enrolment details.",
    approach:"Age-filtered experiences, direct class information and simple sign-up.",
    proofPlan:"Verify tutor details, safeguarding practices, times and age ranges."
  }),
  study({
    id:"terra-landscape-works",title:"Terra Landscape",industry:"Landscaping & garden design",category:"Local Services",
    description:"A grounded outdoor-living concept showcasing projects alongside a concise consultation route.",
    brand:"TERRA / LANDSCAPE",eyebrow:"SPACES FOR OUTSIDE LIFE",headline:"Grow a place of your own.",
    intro:"Outdoor spaces, thoughtfully designed for every season of your life.",
    image:"https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=1400&q=82",
    palette:"forest",profile:"organic",services:["Garden design","Landscape works","Maintenance"],
    action:"Discuss your outdoor space",challenge:"Show design and installation services while qualifying enquiries.",
    approach:"Project stories, service coverage and practical consultation questions.",
    proofPlan:"Use actual completion photography and accurate service-area details."
  })
];
if (WORK_SAMPLES.length !== 20) {
  throw new Error("The public concept gallery must contain exactly twenty distinct studies.");
}
