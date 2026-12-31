export type InstantPreviewFamily =
  | "clinic"
  | "beauty"
  | "local_service"
  | "contractor"
  | "professional"
  | "education"
  | "hospitality"
  | "retail"
  | "creative"
  | "technology";

export type InstantPreviewContent = {
  family: InstantPreviewFamily;
  headline: string;
  subheadline: string;
  serviceDetails: Array<{ title: string; description: string }>;
  faqItems: Array<{ question: string; answer: string }>;
};

type FamilyProfile = {
  headline: string;
  serviceIdeas: string[];
  serviceDescription: string;
  faqQuestions: string[];
};

const FAMILY_PROFILES: Record<InstantPreviewFamily, FamilyProfile> = {
  clinic: {
    headline: "Feel informed before your next appointment.",
    serviceIdeas: ["Care and treatment options", "Preventive care", "Patient guidance"],
    serviceDescription: "A clear overview of the care option, what to ask about and how to discuss suitability with the practice.",
    faqQuestions: ["How do I find out which care option is right for me?", "What should I prepare before an appointment?"],
  },
  beauty: {
    headline: "Make time for care that feels considered.",
    serviceIdeas: ["Signature treatments", "Consultation and planning", "Aftercare guidance"],
    serviceDescription: "Introduce the experience, explain the options and help visitors understand what to ask before booking.",
    faqQuestions: ["How do I choose a suitable treatment?", "What should I know before making an appointment?"],
  },
  local_service: {
    headline: "Make the next service request simple.",
    serviceIdeas: ["Everyday service requests", "Specialist work", "Assessment and advice"],
    serviceDescription: "Explain the work involved, the information customers should share and how to request an assessment.",
    faqQuestions: ["What information should I include in a service request?", "How can I confirm whether my area is covered?"],
  },
  contractor: {
    headline: "Bring your next property project into focus.",
    serviceIdeas: ["Project planning", "Renovation and improvement", "Consultation and quotation"],
    serviceDescription: "Show the project scope, explain the planning conversation and help visitors prepare a useful enquiry.",
    faqQuestions: ["What should I prepare before requesting a quote?", "Can I discuss the project before confirming the scope?"],
  },
  professional: {
    headline: "Clear advice starts with a better conversation.",
    serviceIdeas: ["Core advisory services", "Ongoing business support", "Initial consultation"],
    serviceDescription: "Clarify the service scope, the people it may suit and the information to prepare for an initial discussion.",
    faqQuestions: ["What should I prepare for an initial consultation?", "How can I understand whether the service is suitable?"],
  },
  education: {
    headline: "Give every learning journey a clear starting point.",
    serviceIdeas: ["Learning programmes", "Small-group or individual support", "Enrolment enquiries"],
    serviceDescription: "Explain programme options, who they are designed for and how families can ask about suitability.",
    faqQuestions: ["How do I choose a suitable programme?", "What should parents ask before enrolling?"],
  },
  hospitality: {
    headline: "Give people a reason to plan their next visit.",
    serviceIdeas: ["Food, experiences or services", "Group and special occasions", "Reservations and enquiries"],
    serviceDescription: "Present the experience, surface useful visitor details and make the reservation or enquiry step easy to find.",
    faqQuestions: ["How can I ask about a visit or reservation?", "Can I enquire about group or special arrangements?"],
  },
  retail: {
    headline: "Make discovering your collection feel effortless.",
    serviceIdeas: ["Featured collections", "Product guidance", "Product enquiries"],
    serviceDescription: "Introduce the range, help visitors understand what to compare and make it easy to ask about a product.",
    faqQuestions: ["How can I ask about a product or collection?", "Can I check product details before deciding?"],
  },
  creative: {
    headline: "Show the work. Make the next conversation count.",
    serviceIdeas: ["Portraits and creative projects", "Brand and commercial work", "Project enquiries"],
    serviceDescription: "Show the type of work, explain the creative process and invite visitors to share their project brief.",
    faqQuestions: ["What should I include in a project enquiry?", "Can I discuss a brief before confirming a project?"],
  },
  technology: {
    headline: "Make complex technology easier to understand.",
    serviceIdeas: ["Technology and support services", "Systems and workflow guidance", "Discovery and consultation"],
    serviceDescription: "Explain the service in practical terms, outline the questions to discuss and give teams a clear next step.",
    faqQuestions: ["What details should I share about my current setup?", "Can I discuss requirements before choosing a service?"],
  },
};

const BUSINESS_TYPE_FAMILY: Record<string, InstantPreviewFamily> = {
  "dental-clinic": "clinic",
  "aesthetic-clinic": "clinic",
  "physiotherapy-clinic": "clinic",
  chiropractor: "clinic",
  "medical-clinic": "clinic",
  "wellness-spa": "beauty",
  "salon-spa": "beauty",
  "cleaning-company": "local_service",
  "renovation-contractor": "contractor",
  "pest-control": "local_service",
  electrician: "local_service",
  roofing: "contractor",
  "interior-designer": "contractor",
  "other-local-service": "local_service",
  "accounting-firm": "professional",
  "law-firm": "professional",
  "consultant-coach": "professional",
  "real-estate-agent": "professional",
  "mortgage-advisor": "professional",
  "insurance-agent": "professional",
  "recruitment-agency": "professional",
  "it-support-company": "technology",
  "web-marketing-agency": "professional",
  "other-professional-service": "professional",
  "tuition-centre": "education",
  "childcare-centre": "education",
  restaurant: "hospitality",
  catering: "hospitality",
  boutique: "retail",
  "local-shop": "retail",
  florist: "creative",
  photographer: "creative",
  "personal-brand": "professional",
};

const BUSINESS_TYPE_SERVICE_IDEAS: Record<string, string[]> = {
  "dental-clinic": ["General dental care", "Preventive dentistry", "Restorative treatment options"],
  "aesthetic-clinic": ["Skin consultations", "Aesthetic treatment options", "Aftercare guidance"],
  "physiotherapy-clinic": ["Initial assessment", "Rehabilitation support", "Movement guidance"],
  chiropractor: ["Initial consultation", "Spinal and joint care", "Movement guidance"],
  "medical-clinic": ["General consultations", "Health screening", "Follow-up care"],
  "wellness-spa": ["Wellness treatments", "Massage and body care", "Consultation and aftercare"],
  "salon-spa": ["Hair services", "Beauty treatments", "Personal consultation"],
  "cleaning-company": ["Home cleaning", "Office cleaning", "Deep cleaning"],
  "renovation-contractor": ["Interior renovation", "Space planning", "Project consultation"],
  "pest-control": ["Property inspection", "Treatment options", "Prevention guidance"],
  electrician: ["Electrical installation", "Repairs and troubleshooting", "Safety assessment"],
  roofing: ["Roof inspection", "Roof repair", "Installation and replacement"],
  "interior-designer": ["Residential interiors", "Space planning", "Design consultation"],
  "other-local-service": ["Core service offering", "Specialist services", "Assessment and advice"],
  "accounting-firm": ["Bookkeeping support", "Tax and compliance services", "Business accounting"],
  "law-firm": ["Legal consultation", "Business and contract matters", "Client guidance"],
  "consultant-coach": ["Strategic consulting", "Business advisory", "Implementation support"],
  "real-estate-agent": ["Property buying support", "Property selling support", "Property enquiries"],
  "mortgage-advisor": ["Mortgage advice", "Finance options", "Application guidance"],
  "insurance-agent": ["Personal cover", "Business cover", "Policy reviews"],
  "recruitment-agency": ["Talent search", "Recruitment support", "Employer enquiries"],
  "it-support-company": ["IT support and troubleshooting", "Managed IT services", "Systems review"],
  "web-marketing-agency": ["Website design", "Search visibility", "Lead-generation planning"],
  "other-professional-service": ["Core advisory services", "Specialist support", "Initial consultation"],
  "web-marketing-agency": ["Website design", "Search visibility", "Lead-generation planning"],
  "tuition-centre": ["Subject programmes", "Small-group learning", "Trial class enquiries"],
  "childcare-centre": ["Early learning programmes", "Child development", "Parent enquiries"],
  restaurant: ["Dining and menu", "Group and special occasions", "Table reservations"],
  catering: ["Event catering", "Menu planning", "Event enquiries"],
  boutique: ["Featured collections", "Product guidance", "Product enquiries"],
  "local-shop": ["Featured products", "Product selection", "Store enquiries"],
  florist: ["Bouquets and arrangements", "Wedding and event flowers", "Custom floral enquiries"],
  photographer: ["Portrait photography", "Brand photography", "Project enquiries"],
  "personal-brand": ["Speaking and advisory", "Programmes and services", "Collaboration enquiries"],
};

export function buildInstantPreviewContent(input: {
  businessTypeId: string;
  businessTypeLabel: string;
  businessName: string;
  mainService?: string;
  targetCustomer: string;
  location: string;
}): InstantPreviewContent {
  const family = BUSINESS_TYPE_FAMILY[input.businessTypeId] || "professional";
  const profile = FAMILY_PROFILES[family];
  const serviceIdeas = BUSINESS_TYPE_SERVICE_IDEAS[input.businessTypeId] || profile.serviceIdeas;
  const primaryService = String(input.mainService || "").trim() || serviceIdeas[0];
  const serviceTitles = [primaryService, ...serviceIdeas.filter((service) => service.toLowerCase() !== primaryService.toLowerCase())]
    .slice(0, 3);
  const locationText = input.location.trim() || "your local area";
  const customerText = input.targetCustomer.trim() || "prospective customers";
  const name = input.businessName.trim() || "Your Business";

  return {
    family,
    headline: profile.headline,
    subheadline: `Explore ${primaryService.toLowerCase()} with clear information, useful context and a straightforward next step for ${customerText}. Contact ${name} to confirm the details and availability in ${locationText}.`,
    serviceDetails: serviceTitles.map((title) => ({
      title,
      description: profile.serviceDescription,
    })),
    faqItems: [
      {
        question: profile.faqQuestions[0],
        answer: `Share what you need with ${name}. The team can confirm the available options, suitability and appropriate next step.`,
      },
      {
        question: profile.faqQuestions[1],
        answer: `A short description of your requirements and preferred timing is a useful starting point. Contact ${name} to confirm any details specific to your situation.`,
      },
      {
        question: `Do you serve ${locationText}?`,
        answer: `The website concept includes ${locationText} as the intended service area. Contact ${name} to confirm coverage for your exact location.`,
      },
    ],
  };
}
