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

export type PreviewCopyItem = { title: string; description: string };
export type PreviewFaqItem = { question: string; answer: string };

export type InstantPreviewContent = {
  family: InstantPreviewFamily;
  headline: string;
  subheadline: string;
  aboutText: string;
  serviceSectionTitle: string;
  serviceSectionDescription: string;
  serviceDetails: PreviewCopyItem[];
  highlightTitle: string;
  highlightDescription: string;
  highlightItems: PreviewCopyItem[];
  benefitTitle: string;
  benefitItems: PreviewCopyItem[];
  processTitle: string;
  processDescription: string;
  processItems: PreviewCopyItem[];
  faqItems: PreviewFaqItem[];
};

type CopyVariables = {
  businessName: string;
  mainService: string;
  targetCustomer: string;
  location: string;
  service: string;
};

type FamilyProfile = {
  headline: string;
  subheadline: string;
  aboutText: string;
  serviceSectionTitle: string;
  serviceSectionDescription: string;
  serviceIdeas: string[];
  serviceDescriptions: [string, string, string];
  highlightTitle: string;
  highlightDescription: string;
  highlightItems: PreviewCopyItem[];
  benefitTitle: string;
  benefitItems: PreviewCopyItem[];
  processTitle: string;
  processDescription: string;
  processItems: PreviewCopyItem[];
  faqItems: PreviewFaqItem[];
};

const FAMILY_PROFILES: Record<InstantPreviewFamily, FamilyProfile> = {
  clinic: {
    headline: "Feel informed before your next appointment.",
    subheadline: "Help patients understand the care options, prepare useful questions and contact {businessName} about an appointment in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} services for {targetCustomer}. It gives patients a clearer starting point to explore care options and prepare questions for the practice.\n\nBefore publishing, add the practice's actual background, practitioner biographies, treatment information, credentials and appointment policies.",
    serviceSectionTitle: "Care and treatment options",
    serviceSectionDescription: "Introduce the services patients can ask the practice about, with clear information and no unsupported treatment promises.",
    serviceIdeas: ["General dental care", "Preventive dentistry", "Restorative treatment options"],
    serviceDescriptions: [
      "Explain what {service} covers and the questions a patient may want to discuss with a clinician before booking.",
      "Describe the preventive options the practice offers and what information helps the care team understand a patient's needs.",
      "Introduce restorative options without promising suitability or outcomes; invite patients to discuss their circumstances with the care team.",
    ],
    highlightTitle: "What patients need to know",
    highlightDescription: "Put useful care information before the appointment action.",
    highlightItems: [
      { title: "Understand the options", description: "Explain the available services in plain language and identify what should be discussed with a qualified clinician." },
      { title: "Prepare for a visit", description: "Tell patients how to ask about appointment preparation, records and practical requirements." },
      { title: "Request an appointment", description: "Make it easy to ask the practice about availability and the next step." },
    ],
    benefitTitle: "A more informed care journey",
    benefitItems: [
      { title: "Clear service information", description: "Help patients understand what the practice offers before they get in touch." },
      { title: "Questions welcomed", description: "Make room for patients to ask about suitability, preparation and costs." },
      { title: "A clear booking route", description: "Keep appointment enquiries easy to find without collecting sensitive medical details in a general form." },
    ],
    processTitle: "Before your appointment",
    processDescription: "A simple path from exploring care options to confirming a visit.",
    processItems: [
      { title: "Review the care information", description: "Explore the service information and note any questions." },
      { title: "Discuss your needs", description: "Contact the practice so the care team can advise what should happen next." },
      { title: "Confirm the appointment", description: "Check availability and any preparation required before visiting." },
    ],
    faqItems: [
      { question: "How do I know which care option to ask about?", answer: "Share your concern with {businessName}. A qualified clinician can assess your circumstances and explain appropriate options." },
      { question: "What should I prepare before an appointment?", answer: "Ask {businessName} what to bring. Avoid sending detailed medical records or sensitive health information through a general enquiry form." },
      { question: "How can I check appointment availability?", answer: "Contact {businessName} with your preferred days or times so the team can confirm current availability." },
    ],
  },
  beauty: {
    headline: "Make time for care that feels considered.",
    subheadline: "Explore {mainService}, understand the consultation and aftercare questions to ask, and contact {businessName} to plan your visit in {location}.",
    aboutText: "This draft presents {businessName} as a place to explore {mainService} and understand the experience before making an appointment. It gives visitors room to compare options, ask about preparation and discuss aftercare.\n\nReplace this draft with the studio's real story, treatment menu, practitioner details, policies and verified before-and-after material before publishing.",
    serviceSectionTitle: "Treatments and studio services",
    serviceSectionDescription: "Give each treatment its own explanation so visitors can compare options before arranging a consultation.",
    serviceIdeas: ["Signature treatments", "Consultation and planning", "Aftercare guidance"],
    serviceDescriptions: [
      "Describe what {service} includes, the experience visitors can expect and whether a consultation is recommended beforehand.",
      "Explain how a consultation helps clarify preferences, treatment options and any practical considerations.",
      "Set out the aftercare information visitors should ask about and how the studio can confirm the guidance for a specific treatment.",
    ],
    highlightTitle: "Considered from consultation to aftercare",
    highlightDescription: "Help visitors understand the experience before they book.",
    highlightItems: [
      { title: "Explore treatment options", description: "Present the treatment menu with clear descriptions and useful distinctions." },
      { title: "Discuss personal preferences", description: "Invite visitors to ask about suitability, preparation and expected experience." },
      { title: "Understand aftercare", description: "Make aftercare questions and studio policies easy to find." },
    ],
    benefitTitle: "A more considered studio experience",
    benefitItems: [
      { title: "Know what is offered", description: "Give each treatment a clear description rather than relying on names alone." },
      { title: "Ask before booking", description: "Make consultations and practical questions part of the customer journey." },
      { title: "Plan with confidence", description: "Show visitors how to confirm availability, pricing and aftercare directly with the studio." },
    ],
    processTitle: "Your treatment journey",
    processDescription: "Help visitors understand the steps from first enquiry to aftercare.",
    processItems: [
      { title: "Explore the treatments", description: "Compare the services and identify what you would like to discuss." },
      { title: "Arrange a consultation", description: "Ask the studio about suitability, timing and preparation." },
      { title: "Confirm your visit", description: "Check availability, pricing and aftercare information before booking." },
    ],
    faqItems: [
      { question: "Should I arrange a consultation first?", answer: "Contact {businessName} to ask whether a consultation is recommended for the treatment you are considering." },
      { question: "What should I know about preparation and aftercare?", answer: "Preparation and aftercare vary by service. Ask the studio for the current guidance that applies to your chosen treatment." },
      { question: "How can I check treatment availability and pricing?", answer: "Share the service you are interested in and your preferred timing so the studio can confirm its current options." },
    ],
  },
  local_service: {
    headline: "Make the next service request simple.",
    subheadline: "Help {targetCustomer} understand {mainService}, know what details to share and request a service assessment from {businessName} in {location}.",
    aboutText: "This draft explains how {businessName} can present {mainService} to {targetCustomer}. The page structure helps visitors understand the type of work, prepare useful job details and make a service enquiry.\n\nBefore publishing, add the real service list, operating areas, response arrangements, business history and any licences or insurance details that apply.",
    serviceSectionTitle: "Local services",
    serviceSectionDescription: "Separate the main jobs and service options so customers can quickly identify the help they need.",
    serviceIdeas: ["Home cleaning", "Office cleaning", "Deep cleaning"],
    serviceDescriptions: [
      "Explain what {service} includes, what property or job details the team needs and whether an initial assessment is required.",
      "Describe how customers can prepare the site, access details or photos that help {businessName} understand the request.",
      "Set out how the scope, timing and any quotation can be confirmed before work is arranged.",
    ],
    highlightTitle: "Clear from first enquiry to service",
    highlightDescription: "Make the request process easier for customers to understand.",
    highlightItems: [
      { title: "Choose the right service", description: "Group common jobs and explain the difference between each service option." },
      { title: "Share useful details", description: "Tell customers which photos, measurements or access information may help with an assessment." },
      { title: "Confirm the service area", description: "Give visitors a direct way to check coverage for their suburb or property address." },
    ],
    benefitTitle: "A practical service experience",
    benefitItems: [
      { title: "Know what to request", description: "Help visitors match their job to the relevant service." },
      { title: "Prepare the details", description: "Make it clear what information can speed up an initial assessment." },
      { title: "Confirm before work begins", description: "Encourage customers to agree on scope, timing and price before booking." },
    ],
    processTitle: "From request to completed work",
    processDescription: "Show customers what happens after they make an enquiry.",
    processItems: [
      { title: "Describe the job", description: "Share the type of service, property details and preferred timing." },
      { title: "Confirm the scope", description: "Ask {businessName} about site assessment, access and quotation requirements." },
      { title: "Arrange the service", description: "Confirm the agreed work, timing and next steps before the visit." },
    ],
    faqItems: [
      { question: "What details should I include in a service request?", answer: "Share your suburb, the type of job, property size or relevant measurements, preferred timing and any useful photos." },
      { question: "How can I confirm whether my address is covered?", answer: "Send {businessName} your suburb or postcode so the team can confirm current service coverage." },
      { question: "Will I receive a quotation before work starts?", answer: "Ask the business what assessment is needed and confirm the scope, price and timing before authorising the work." },
    ],
  },
  contractor: {
    headline: "Bring your next property project into focus.",
    subheadline: "Explore {mainService}, understand the planning and quotation process, and share your project details with {businessName} in {location}.",
    aboutText: "This draft positions {businessName} around {mainService} for {targetCustomer}. It is organised to help visitors explore project options, understand what to prepare and request a conversation about scope and timing.\n\nReplace this text with the contractor's actual experience, project photos, service coverage, team details and verified licence or insurance information before publishing.",
    serviceSectionTitle: "Project and renovation services",
    serviceSectionDescription: "Show the different stages and types of property work so visitors can identify where their project fits.",
    serviceIdeas: ["Interior renovation", "Space planning", "Project consultation"],
    serviceDescriptions: [
      "Describe the type of {service} available and the property details a contractor should review before confirming scope.",
      "Explain how layout, materials, measurements and site conditions can shape the project discussion.",
      "Help customers understand what to prepare for an initial consultation and quotation request.",
    ],
    highlightTitle: "A clearer project journey",
    highlightDescription: "Turn an initial project idea into a useful conversation about scope and next steps.",
    highlightItems: [
      { title: "Define the project", description: "Help homeowners describe the space, type of work and outcome they have in mind." },
      { title: "Understand the details", description: "Explain how measurements, site access, materials and timing affect project planning." },
      { title: "Request a quotation", description: "Make it easy to share project information and ask what is needed for a quote." },
    ],
    benefitTitle: "Plan the work before it begins",
    benefitItems: [
      { title: "Compare the project options", description: "Separate renovation, improvement and consultation services." },
      { title: "Prepare for assessment", description: "Show which photos, measurements or site details may be useful." },
      { title: "Agree the scope", description: "Encourage a clear discussion of deliverables, materials, timing and price before work starts." },
    ],
    processTitle: "From project idea to quotation",
    processDescription: "Give homeowners a clear view of how an initial enquiry can progress.",
    processItems: [
      { title: "Share the project brief", description: "Describe the property, the work you have in mind and your preferred timing." },
      { title: "Review the site and scope", description: "Confirm whether measurements, photos or an on-site assessment are required." },
      { title: "Confirm the quotation", description: "Review the proposed work, exclusions, materials and schedule before agreeing to proceed." },
    ],
    faqItems: [
      { question: "What should I prepare before requesting a renovation quote?", answer: "Share photos, approximate measurements, the property location, the type of work and your preferred timeframe." },
      { question: "Will the contractor need to visit the property?", answer: "Some projects require a site assessment. Contact {businessName} to confirm what is needed for your type of work." },
      { question: "What should a project quotation include?", answer: "Ask for the scope, materials, exclusions, estimated schedule and payment terms to be clearly documented before proceeding." },
    ],
  },
  professional: {
    headline: "Clear advice starts with a better conversation.",
    subheadline: "Explore {mainService}, understand what to prepare and start a focused discussion with {businessName} for {targetCustomer} in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} services for {targetCustomer}. It helps prospective clients understand the type of support being offered and what to prepare before an initial discussion.\n\nAdd the firm's actual background, adviser biographies, qualifications, professional memberships, service boundaries and engagement terms before publishing.",
    serviceSectionTitle: "Advisory and professional services",
    serviceSectionDescription: "Explain the firm's service areas with enough context for potential clients to identify the relevant conversation.",
    serviceIdeas: ["Core advisory services", "Ongoing business support", "Initial consultation"],
    serviceDescriptions: [
      "Clarify the scope of {service}, the type of situation it supports and what an initial discussion can establish.",
      "Explain how ongoing support is arranged, what information may be required and which responsibilities need to be agreed.",
      "Describe what a first consultation can cover, including objectives, scope, timing and next steps.",
    ],
    highlightTitle: "What clients need to know",
    highlightDescription: "Make scope, fit and the first conversation easy to understand.",
    highlightItems: [
      { title: "Understand the service", description: "Explain the problems or tasks the firm can discuss without promising a particular outcome." },
      { title: "Prepare the right information", description: "Help prospective clients understand which background documents or details may be useful." },
      { title: "Agree the engagement", description: "Make it easy to ask about scope, fees, responsibilities and timing before proceeding." },
    ],
    benefitTitle: "A clear, informed client journey",
    benefitItems: [
      { title: "Know where to start", description: "Present service areas in language that prospective clients can recognise." },
      { title: "Understand the scope", description: "Explain what an initial conversation can and cannot establish." },
      { title: "Discuss terms openly", description: "Invite questions about fees, timing, responsibilities and engagement arrangements." },
    ],
    processTitle: "From first conversation to engagement",
    processDescription: "Set expectations for a professional service enquiry.",
    processItems: [
      { title: "Share the situation", description: "Outline your objectives, context and the type of help you are looking for." },
      { title: "Discuss the scope", description: "Confirm what the firm can advise on, what is excluded and what information is required." },
      { title: "Agree the engagement", description: "Review fees, responsibilities and timing before work begins." },
    ],
    faqItems: [
      { question: "What should I prepare for an initial consultation?", answer: "A short summary of your objectives, relevant dates and key documents is a useful starting point. The firm can confirm what else is needed." },
      { question: "How are fees and scope agreed?", answer: "Ask {businessName} to outline the proposed scope, fee basis, responsibilities and any exclusions before you engage the firm." },
      { question: "Can I discuss my situation before committing?", answer: "Contact the firm to ask whether an initial discussion is available and what information it can cover." },
    ],
  },
  education: {
    headline: "Give every learning journey a clear starting point.",
    subheadline: "Help families explore {mainService}, understand the learning options and ask {businessName} about suitability and enrolment in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} programmes for {targetCustomer}. It helps parents and learners compare the learning options, understand how classes are arranged and find the right next question to ask.\n\nBefore publishing, add the centre's real teaching approach, programme levels, tutor biographies, class sizes, schedules, fees and safeguarding information.",
    serviceSectionTitle: "Learning programmes",
    serviceSectionDescription: "Make it easy for families to compare subjects, learning formats and programme levels.",
    serviceIdeas: ["Subject programmes", "Small-group learning", "Trial class enquiries"],
    serviceDescriptions: [
      "Explain which subjects and levels {service} is intended to cover and how families can check the right fit.",
      "Describe the class format, group size and how learning needs are discussed before enrolment.",
      "Show how parents can ask about a trial, schedule, available places and the enrolment process.",
    ],
    highlightTitle: "A clearer path to learning",
    highlightDescription: "Give parents useful details before they enquire about a place.",
    highlightItems: [
      { title: "Compare programme levels", description: "Show the subjects, age groups or year levels covered by each programme." },
      { title: "Understand the class format", description: "Explain group size, lesson format and how learning needs are discussed." },
      { title: "Ask about enrolment", description: "Make trial classes, schedules and available places easy to enquire about." },
    ],
    benefitTitle: "Support for the next learning step",
    benefitItems: [
      { title: "Choose a suitable programme", description: "Help families match a subject and level to the learner's current needs." },
      { title: "Know what to expect", description: "Explain the teaching format, schedules and what learners may need to bring." },
      { title: "Plan enrolment", description: "Show parents how to ask about trials, fees and available places." },
    ],
    processTitle: "From enquiry to enrolment",
    processDescription: "Make the steps clear for parents and learners.",
    processItems: [
      { title: "Share the learner's needs", description: "Tell the centre the learner's age or year level, subject and goals." },
      { title: "Discuss the programme", description: "Confirm the suitable level, class format, schedule and fees." },
      { title: "Arrange a trial or enrolment", description: "Ask about available places and the next enrolment step." },
    ],
    faqItems: [
      { question: "How do I choose the right programme level?", answer: "Share the learner's age or year level, subject and current learning goals so {businessName} can explain the available options." },
      { question: "Can my child try a class before enrolling?", answer: "Ask the centre whether trial classes are available, what they involve and how to arrange one." },
      { question: "What should I ask about before enrolment?", answer: "Confirm the schedule, class size, fees, learning materials, make-up policy and the information the centre needs." },
    ],
  },
  hospitality: {
    headline: "Give people a reason to plan their next visit.",
    subheadline: "Explore {mainService}, review the dining or event details and contact {businessName} about a table or gathering in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} experience for guests planning a visit in {location}. It gives visitors a place to explore the offer, ask about group arrangements and find the reservation route.\n\nReplace this draft with the venue's real story, menu, opening hours, address, dietary information, event options and booking policies before publishing.",
    serviceSectionTitle: "Dining and occasion options",
    serviceSectionDescription: "Show the menu, dining formats and group options that guests may want to ask about.",
    serviceIdeas: ["Dining and menu", "Group and special occasions", "Table reservations"],
    serviceDescriptions: [
      "Introduce {service}, the dining format and the details guests should review before visiting.",
      "Explain the options for groups or special occasions and what information is needed to plan an event enquiry.",
      "Make reservation details clear, including party size, preferred timing and how availability is confirmed.",
    ],
    highlightTitle: "Plan a visit that fits",
    highlightDescription: "Surface the details guests usually need before making a reservation.",
    highlightItems: [
      { title: "Explore the menu or experience", description: "Present the food, dining style or event offer with clear categories." },
      { title: "Plan for your group", description: "Explain how guests can ask about group sizes, special occasions and dietary requirements." },
      { title: "Make a reservation enquiry", description: "Keep the booking route visible and explain how the venue confirms availability." },
    ],
    benefitTitle: "A thoughtful visit, from planning to table",
    benefitItems: [
      { title: "Know what is on offer", description: "Help guests understand the menu, dining format or event experience." },
      { title: "Ask about arrangements", description: "Make group bookings, dietary questions and special requests easy to raise." },
      { title: "Confirm before travelling", description: "Show how to check the latest hours, address and table availability." },
    ],
    processTitle: "Plan your visit",
    processDescription: "Help guests move from browsing to a confirmed reservation.",
    processItems: [
      { title: "Explore the offer", description: "Review the menu, dining style and available arrangements." },
      { title: "Share your plans", description: "Tell the venue your preferred date, party size and any special requirements." },
      { title: "Confirm the reservation", description: "Wait for the venue to confirm availability and booking details." },
    ],
    faqItems: [
      { question: "How can I check table availability?", answer: "Contact {businessName} with your preferred date, time and party size so the venue can confirm current availability." },
      { question: "Can I ask about dietary requirements?", answer: "Share your dietary needs with the venue before booking so the team can confirm what can be accommodated." },
      { question: "Can the venue host a group or special occasion?", answer: "Ask about group size, minimum arrangements, menu options and any booking terms that apply to your event." },
    ],
  },
  retail: {
    headline: "Make discovering your collection feel effortless.",
    subheadline: "Explore {mainService}, compare the collection and contact {businessName} about product details or availability in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} collection for shoppers looking for {targetCustomer}. It is organised to help visitors discover the range, compare product options and ask the store about a purchase.\n\nBefore publishing, add the real brand story, product range, prices, stock information, shipping or collection arrangements and returns policy.",
    serviceSectionTitle: "Explore the collection",
    serviceSectionDescription: "Use distinct collection and product categories to help shoppers find the items they want.",
    serviceIdeas: ["Featured collections", "Product guidance", "Product enquiries"],
    serviceDescriptions: [
      "Introduce the {service} range and explain the product styles, categories or uses shoppers can explore.",
      "Help customers compare materials, sizes, care information and other details that matter when choosing a product.",
      "Explain how shoppers can ask about current stock, pricing, delivery or collection before purchasing.",
    ],
    highlightTitle: "A more considered way to shop",
    highlightDescription: "Help shoppers discover the range and make an informed product enquiry.",
    highlightItems: [
      { title: "Browse by collection", description: "Give products clear categories and highlight the range visitors can explore." },
      { title: "Compare the details", description: "Surface sizes, materials, finishes, care and other useful buying information." },
      { title: "Check availability", description: "Make it easy to ask about stock, pricing, delivery and collection options." },
    ],
    benefitTitle: "Make choosing easier",
    benefitItems: [
      { title: "Find the right category", description: "Organise products so visitors can quickly find relevant options." },
      { title: "Understand the details", description: "Explain materials, sizing, use and care rather than relying on images alone." },
      { title: "Ask before purchasing", description: "Provide a clear route to confirm price, stock and fulfilment arrangements." },
    ],
    processTitle: "From discovery to purchase",
    processDescription: "A clear path from browsing the collection to checking product details.",
    processItems: [
      { title: "Explore the range", description: "Browse the collections and identify the products you like." },
      { title: "Compare product details", description: "Review materials, dimensions, availability and care information." },
      { title: "Confirm your order", description: "Contact the store to check price, stock and delivery or collection arrangements." },
    ],
    faqItems: [
      { question: "How can I check whether a product is in stock?", answer: "Send {businessName} the product name or reference so the store can confirm current stock and availability." },
      { question: "Can I ask about size, materials or product care?", answer: "Yes. Share the product you are considering and ask the store to confirm its specifications and care guidance." },
      { question: "What should I check before placing an order?", answer: "Confirm the price, stock, delivery or collection options, returns policy and any product-specific conditions." },
    ],
  },
  creative: {
    headline: "Show the work. Make the next conversation count.",
    subheadline: "Explore {mainService}, see the creative process and share your brief with {businessName} for a project in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} work for {targetCustomer}. It creates a clear route from viewing the work to discussing a brief, deliverables and project timing.\n\nReplace the sample direction with the creator's real portfolio, project descriptions, usage rights, process, pricing approach and contact details before publishing.",
    serviceSectionTitle: "Creative services",
    serviceSectionDescription: "Separate the creative disciplines and project types so visitors can find work relevant to their brief.",
    serviceIdeas: ["Portraits and creative projects", "Brand and commercial work", "Project enquiries"],
    serviceDescriptions: [
      "Show the type of {service} available and the style, setting or intended use visitors can discuss.",
      "Explain how a commercial or brand brief is planned, including the audience, usage and deliverables.",
      "Help visitors prepare a project brief with goals, references, timing and budget expectations.",
    ],
    highlightTitle: "A thoughtful creative process",
    highlightDescription: "Explain what goes into a project before asking visitors to enquire.",
    highlightItems: [
      { title: "Explore relevant work", description: "Group the portfolio by project type, style or audience when approved examples are available." },
      { title: "Understand the brief", description: "Explain how objectives, references, usage and deliverables shape the project." },
      { title: "Discuss the project", description: "Make it easy to ask about availability, fees, rights and the next step." },
    ],
    benefitTitle: "From creative idea to clear brief",
    benefitItems: [
      { title: "Find the right service", description: "Help visitors understand the different project types and creative options." },
      { title: "Set clear expectations", description: "Explain the brief, review, delivery and usage conversations." },
      { title: "Discuss the scope", description: "Invite enquiries about timing, deliverables, fees and rights before a project begins." },
    ],
    processTitle: "From brief to final delivery",
    processDescription: "Make the project stages clear for a new client.",
    processItems: [
      { title: "Share the brief", description: "Describe your goals, audience, preferred style and intended use." },
      { title: "Agree the scope", description: "Confirm deliverables, timeline, usage rights and pricing." },
      { title: "Review and deliver", description: "Discuss review stages and how final assets will be supplied." },
    ],
    faqItems: [
      { question: "What should I include in a project enquiry?", answer: "Share the project goal, audience, references, intended usage, deliverables and preferred timeline." },
      { question: "Can I discuss a brief before confirming a project?", answer: "Contact {businessName} with an outline of the idea and ask what can be covered in an initial discussion." },
      { question: "How are deliverables and usage rights agreed?", answer: "Ask for the proposed deliverables, revision process, usage rights, fees and delivery dates to be documented before work begins." },
    ],
  },
  technology: {
    headline: "Make complex technology easier to understand.",
    subheadline: "Explore {mainService}, explain your current setup and discuss practical requirements with {businessName} in {location}.",
    aboutText: "This draft introduces {businessName} and its {mainService} services for {targetCustomer}. It helps visitors understand the technology or support areas being discussed and how a discovery conversation can identify requirements.\n\nBefore publishing, add the actual supported platforms, service boundaries, response arrangements, security practices, team details and verified customer evidence.",
    serviceSectionTitle: "Technology and support services",
    serviceSectionDescription: "Explain the systems, support options and workflows the team can actually help customers discuss.",
    serviceIdeas: ["Technology and support services", "Systems and workflow guidance", "Discovery and consultation"],
    serviceDescriptions: [
      "Describe the scope of {service}, the systems involved and what information helps the team understand the current setup.",
      "Explain the workflow or integration questions visitors can raise, without implying compatibility before it is checked.",
      "Outline what a discovery discussion can cover, including requirements, constraints, risks and next steps.",
    ],
    highlightTitle: "Technology that fits the way you work",
    highlightDescription: "Help teams understand the practical questions before choosing a system or service.",
    highlightItems: [
      { title: "Understand the current setup", description: "Invite teams to describe their tools, users, workflows and current challenges." },
      { title: "Check requirements first", description: "Make room to discuss compatibility, security, data and integration requirements." },
      { title: "Agree the next step", description: "Show how a discovery conversation can clarify scope and implementation options." },
    ],
    benefitTitle: "A practical technology decision",
    benefitItems: [
      { title: "Start with the workflow", description: "Frame the discussion around the task or business process that needs attention." },
      { title: "Review the constraints", description: "Surface integrations, access, privacy, security and migration questions early." },
      { title: "Confirm the scope", description: "Encourage teams to agree on requirements, responsibilities and support arrangements." },
    ],
    processTitle: "From discovery to a practical plan",
    processDescription: "Show how a technology enquiry can move from a problem statement to a defined scope.",
    processItems: [
      { title: "Describe the current setup", description: "Share the tools, users, workflow and problem you want to address." },
      { title: "Review requirements", description: "Discuss compatibility, integrations, access and any technical constraints." },
      { title: "Agree a plan", description: "Confirm the scope, responsibilities, timeline and support model before implementation." },
    ],
    faqItems: [
      { question: "What details should I share about my current setup?", answer: "List the tools involved, number of users, key workflow and the problem you want to solve. Do not send passwords or secret keys." },
      { question: "Can you confirm software or system compatibility?", answer: "Share the product names and versions so {businessName} can review requirements before confirming compatibility." },
      { question: "What happens during a discovery conversation?", answer: "Use the discussion to clarify objectives, integrations, access, data, constraints and the possible next steps." },
    ],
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

const boundedText = (value: string, fallback: string, limit = 120) =>
  String(value || "").trim().replace(/\s+/g, " ").slice(0, limit) || fallback;

const renderCopy = (template: string, variables: CopyVariables) =>
  template.replace(/\{(businessName|mainService|targetCustomer|location|service)\}/g, (_match, key: keyof CopyVariables) => variables[key]);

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
  const name = boundedText(input.businessName, "Your Business");
  const targetCustomer = boundedText(input.targetCustomer, "prospective customers", 80);
  const location = boundedText(input.location, "your local area", 80);
  const serviceIdeas = BUSINESS_TYPE_SERVICE_IDEAS[input.businessTypeId] || profile.serviceIdeas;
  const mainService = boundedText(input.mainService || "", serviceIdeas[0], 90);
  const serviceTitles = [mainService, ...serviceIdeas.filter((service) => service.toLowerCase() !== mainService.toLowerCase())].slice(0, 3);

  const variables: CopyVariables = { businessName: name, mainService, targetCustomer, location, service: mainService };
  const serviceDetails = serviceTitles.map((title, index) => ({
    title,
    description: renderCopy(profile.serviceDescriptions[index], { ...variables, service: title }),
  }));

  return {
    family,
    headline: profile.headline,
    subheadline: renderCopy(profile.subheadline, variables),
    aboutText: renderCopy(profile.aboutText, variables),
    serviceSectionTitle: profile.serviceSectionTitle,
    serviceSectionDescription: renderCopy(profile.serviceSectionDescription, variables),
    serviceDetails,
    highlightTitle: profile.highlightTitle,
    highlightDescription: renderCopy(profile.highlightDescription, variables),
    highlightItems: profile.highlightItems.map((item) => ({
      title: item.title,
      description: renderCopy(item.description, variables),
    })),
    benefitTitle: profile.benefitTitle,
    benefitItems: profile.benefitItems.map((item) => ({
      title: item.title,
      description: renderCopy(item.description, variables),
    })),
    processTitle: profile.processTitle,
    processDescription: renderCopy(profile.processDescription, variables),
    processItems: profile.processItems.map((item) => ({
      title: item.title,
      description: renderCopy(item.description, variables),
    })),
    faqItems: profile.faqItems.map((item) => ({
      question: item.question,
      answer: renderCopy(item.answer, variables),
    })),
  };
}
