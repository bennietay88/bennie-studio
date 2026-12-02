export type TestimonialProof = {
  text?: string;
  name?: string;
  author?: string;
  role?: string;
};

const genericIdentity = /^(?:verified client|happy customer|repeat customer|local customer|customer name|client name|testimonial customer)$/i;
const cannedProof = [
  /made the process clear, professional, and easy to trust from the first conversation/i,
  /the team explained every step and helped us choose the right solution without pressure/i,
];

/** Remove known template proof before a site preview or public render can imply it is real. */
export function isPlaceholderTestimonial(item: TestimonialProof): boolean {
  const identity = [item.name, item.author, item.role]
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .some((value) => genericIdentity.test(value));
  const text = typeof item.text === "string" ? item.text.trim() : "";

  return identity || !text || cannedProof.some((pattern) => pattern.test(text));
}

export function filterPlaceholderTestimonials<T extends TestimonialProof>(items: T[]): T[] {
  return items.filter((item) => !isPlaceholderTestimonial(item));
}
