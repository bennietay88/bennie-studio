export type AiGenerationBusinessContext = {
  businessName: string;
  industry?: string | null;
  location?: string | null;
  tone?: string | null;
  businessNature?: string | null;
};

function contextLines(context: AiGenerationBusinessContext): string[] {
  return [
    `Business: ${context.businessName}`,
    `Industry: ${context.industry?.trim() || "not specified"}`,
    `Location: ${context.location?.trim() || "not specified"}`,
    `Tone: ${context.tone?.trim() || "professional"}`,
    `Business context: ${context.businessNature?.trim() || "not provided"}`,
  ];
}

export function buildPageContentPrompt(input: AiGenerationBusinessContext & { pageTitle: string }): string {
  return [
    `Generate page content for "${input.pageTitle}".`,
    ...contextLines(input),
    "Use only the supplied facts. Do not invent claims, clients, certifications, testimonials, or performance results.",
  ].join("\n");
}

export function buildSectionContentPrompt(input: AiGenerationBusinessContext & {
  sectionType: string;
  customPrompt?: string;
}): string {
  return [
    `Generate a ${input.sectionType} section.`,
    ...contextLines(input),
    input.customPrompt?.trim() ? `Additional direction: ${input.customPrompt.trim()}` : "",
    "Use only the supplied facts. Do not invent claims, clients, certifications, testimonials, or performance results.",
  ].filter(Boolean).join("\n");
}

export function buildGeoContentPrompt(input: AiGenerationBusinessContext): string {
  return [
    `Generate SEO/GEO metadata for ${input.businessName}.`,
    ...contextLines(input),
    "Use local references only when supported by the supplied location and business context. Do not invent service areas, rankings, or business claims.",
  ].join("\n");
}

export function resolveAiGenerationScope(context: any): { businessId?: string; websiteId?: string } {
  return {
    businessId: context?.businessId || context?.id || undefined,
    websiteId: context?.websiteId || undefined,
  };
}
