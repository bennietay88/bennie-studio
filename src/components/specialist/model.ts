export type SpecialistNicheKind = "clinic" | "contractor" | "education" | "restaurant" | "law";

export type SpecialistEntry = {
  title: string;
  description: string;
  meta?: string;
  imageUrl?: string;
};

export type SpecialistPerson = {
  name: string;
  role: string;
  credentials?: string;
  imageUrl?: string;
};

export type SpecialistNicheExperience = {
  kind: SpecialistNicheKind;
  eyebrow: string;
  title: string;
  intro: string;
  primaryTitle: string;
  secondaryTitle: string;
  peopleTitle: string;
  actionLabel: string;
  primaryItems: SpecialistEntry[];
  secondaryItems: SpecialistEntry[];
  people: SpecialistPerson[];
};

const COPY: Record<SpecialistNicheKind, Omit<SpecialistNicheExperience, "kind" | "primaryItems" | "secondaryItems" | "people">> = {
  clinic: {
    eyebrow: "Patient information",
    title: "Care information, made easier to understand",
    intro: "Explore the services and practical information provided by the clinic. Contact the team to confirm suitability, availability and the right next step.",
    primaryTitle: "Treatments and services",
    secondaryTitle: "Before your appointment",
    peopleTitle: "Meet the practitioners",
    actionLabel: "Request an appointment",
  },
  contractor: {
    eyebrow: "Projects and services",
    title: "A clearer view of the work we do",
    intro: "Explore the services, project examples and process information supplied by the business. Request a discussion to confirm scope, timing and quotation requirements.",
    primaryTitle: "Services",
    secondaryTitle: "Selected projects",
    peopleTitle: "The team",
    actionLabel: "Request a quotation",
  },
  education: {
    eyebrow: "Learning programmes",
    title: "Find the right learning pathway",
    intro: "Explore the programmes and class information provided by the centre. Contact the team to confirm levels, schedules, suitability and trial-class availability.",
    primaryTitle: "Programmes",
    secondaryTitle: "Learning levels",
    peopleTitle: "Meet the educators",
    actionLabel: "Ask about a trial class",
  },
  restaurant: {
    eyebrow: "Food and dining",
    title: "Discover the menu and dining experience",
    intro: "Explore the menu highlights and dining information supplied by the restaurant. Contact the team to confirm current availability, prices and reservation details.",
    primaryTitle: "Menu highlights",
    secondaryTitle: "Dining and events",
    peopleTitle: "Our team",
    actionLabel: "Make an enquiry",
  },
  law: {
    eyebrow: "Legal services",
    title: "Understand the areas in which we practise",
    intro: "Explore the practice areas and consultation information provided by the firm. Contact the team to confirm whether the firm can assist with your specific matter.",
    primaryTitle: "Practice areas",
    secondaryTitle: "How we work",
    peopleTitle: "Meet the legal team",
    actionLabel: "Request a consultation",
  },
};

export const SPECIALIST_NICHE_KINDS: SpecialistNicheKind[] = [
  "clinic",
  "contractor",
  "education",
  "restaurant",
  "law",
];

export function isSpecialistNicheKind(value: unknown): value is SpecialistNicheKind {
  return typeof value === "string" && SPECIALIST_NICHE_KINDS.includes(value as SpecialistNicheKind);
}

export function createSpecialistNicheExperience(
  kind: SpecialistNicheKind,
  businessName: string,
  primaryItems: SpecialistEntry[] = [],
): SpecialistNicheExperience {
  const copy = COPY[kind];
  return {
    kind,
    ...copy,
    title: copy.title,
    intro: copy.intro.replace(/the clinic|the restaurant|the firm|the centre|the business/gi, businessName || "the business"),
    primaryItems: primaryItems.slice(0, 8).map((item) => ({
      title: String(item.title || "").trim().slice(0, 120),
      description: String(item.description || "").trim().slice(0, 500),
      meta: String(item.meta || "").trim().slice(0, 100),
      imageUrl: String(item.imageUrl || "").trim().slice(0, 1000),
    })),
    secondaryItems: [],
    people: [],
  };
}

export function normaliseSpecialistNicheExperience(value: unknown): SpecialistNicheExperience | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<SpecialistNicheExperience>;
  if (!isSpecialistNicheKind(source.kind)) return null;
  const defaults = createSpecialistNicheExperience(source.kind, "the business");
  const cleanEntries = (entries: unknown): SpecialistEntry[] =>
    (Array.isArray(entries) ? entries : []).slice(0, 12).map((entry) => {
      const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
      return {
        title: String(item.title || "").trim().slice(0, 120),
        description: String(item.description || "").trim().slice(0, 500),
        meta: String(item.meta || "").trim().slice(0, 100),
        imageUrl: String(item.imageUrl || "").trim().slice(0, 1000),
      };
    }).filter((entry) => entry.title);
  const people = (Array.isArray(source.people) ? source.people : []).slice(0, 8).map((person) => {
    const item = person && typeof person === "object" ? person as Record<string, unknown> : {};
    return {
      name: String(item.name || "").trim().slice(0, 100),
      role: String(item.role || "").trim().slice(0, 100),
      credentials: String(item.credentials || "").trim().slice(0, 240),
      imageUrl: String(item.imageUrl || "").trim().slice(0, 1000),
    };
  }).filter((person) => person.name || person.role);
  return {
    kind: source.kind,
    eyebrow: String(source.eyebrow || defaults.eyebrow).trim().slice(0, 80),
    title: String(source.title || defaults.title).trim().slice(0, 140),
    intro: String(source.intro || defaults.intro).trim().slice(0, 500),
    primaryTitle: String(source.primaryTitle || defaults.primaryTitle).trim().slice(0, 100),
    secondaryTitle: String(source.secondaryTitle || defaults.secondaryTitle).trim().slice(0, 100),
    peopleTitle: String(source.peopleTitle || defaults.peopleTitle).trim().slice(0, 100),
    actionLabel: String(source.actionLabel || defaults.actionLabel).trim().slice(0, 80),
    primaryItems: cleanEntries(source.primaryItems),
    secondaryItems: cleanEntries(source.secondaryItems),
    people,
  };
}
