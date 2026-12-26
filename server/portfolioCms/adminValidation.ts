import { z } from "zod";
import { isActivePublicHttpsUrl } from "./publicLinks.js";

const httpsUrl = z.string().trim().url().max(1000).refine((value) => isActivePublicHttpsUrl(value), "URL must use HTTPS and an active host");
const optionalPublicUrl = z.string().trim().max(1000).refine((value) => value === "" || isActivePublicHttpsUrl(value), "URL must use HTTPS and an active host").optional().or(z.literal(""));

export const portfolioSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(200),
  client: z.string().trim().max(150).optional().default(""),
  /** Internal-only reference to the client's written permission or release. Never included in public portfolio output. */
  publicationEvidence: z.string().trim().max(500).optional().default(""),
  industry: z.string().trim().max(100),
  category: z.string().trim().max(100),
  classification: z.enum(["Client Project", "Internal Product", "Internal Demo", "Concept Project", "Template", "Redesign Exercise"]).default("Concept Project"),
  year: z.string().trim().max(10),
  image: httpsUrl,
  color: z.string().trim().max(50).optional(),
  description: z.string().trim().max(2000),
  challenge: z.string().trim().max(2000),
  solution: z.string().trim().max(2000),
  tags: z.array(z.string().trim().max(100)).max(20),
  published: z.boolean(),
  approvedForPublication: z.boolean().default(false).optional(),
  displayOrder: z.number().int().min(0).max(999).optional().default(100),
  mobileImage: optionalPublicUrl,
  galleryImages: z.array(httpsUrl).max(8).optional().default([]),
  serviceType: z.enum(["managed", "wordpress"]).optional().default("managed"),
  ctaLabel: z.string().trim().max(100).optional().default(""),
  ctaUrl: optionalPublicUrl,
  featured: z.boolean().optional().default(false),
  projectUrl: optionalPublicUrl,
  caseStudyUrl: z.string().trim().max(1000).refine((value) => value === "" || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || isActivePublicHttpsUrl(value), "Case study URL must be a local path or active HTTPS URL").optional().or(z.literal("")),
  pages: z.array(z.string().trim().max(100)).max(30).default([]),
  style: z.string().trim().max(120).optional().default(""),
  location: z.string().trim().max(120).optional().default(""),
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/).or(z.literal("")).optional().default(""),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).or(z.literal("")).optional().default(""),
  results: z.array(z.object({
    label: z.string().trim().max(100),
    value: z.string().trim().max(100)
  })).max(10).default([])
}).strict();

export const locationSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().max(150),
  seoTitle: z.string().trim().max(200),
  metaDescription: z.string().trim().max(500),
  heroHeadline: z.string().trim().max(200),
  heroSubheadline: z.string().trim().max(500),
  localIntro: z.string().trim().max(1000),
  faqs: z.array(z.object({
    question: z.string().trim().max(300),
    answer: z.string().trim().max(1000)
  })).max(20),
  approvedForPublication: z.boolean().default(false).optional()
}).strict();

export const nicheSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().max(100),
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  commonProblems: z.array(z.string()).optional(),
  conversionFeatures: z.array(z.string()).optional(),
  recommendedSections: z.array(z.object({
    step: z.string(),
    title: z.string(),
    desc: z.string()
  })).optional(),
  relatedPortfolioProjects: z.array(z.string()).optional(),
  relatedLocations: z.array(z.string()).optional(),
  metaTitle: z.string().trim().max(200).optional(),
  metaDescription: z.string().trim().max(500).optional(),
  approvedForPublication: z.boolean().default(false).optional()
}).strict();

export const examplePageSchema = z.object({
  id: z.string().optional(),
  slug: z.string().trim().max(100),
  title: z.string().trim().max(200),
  intro: z.string().trim().max(2000).optional(),
  whoItIsFor: z.string().trim().max(1000).optional(),
  whatMakesItEffective: z.array(z.string()).optional(),
  suggestedNiches: z.array(z.string()).optional(),
  suggestedLocations: z.array(z.string()).optional(),
  faq: z.array(z.object({
    q: z.string().trim().max(300),
    a: z.string().trim().max(2000)
  })).optional(),
  metaTitle: z.string().trim().max(200).optional(),
  metaDescription: z.string().trim().max(500).optional(),
  canonicalUrl: z.string().trim().max(500).optional(),
  ctaTextMain: z.string().trim().max(100).optional(),
  ctaLinkMain: z.string().trim().max(500).optional(),
  ctaTextSecondary: z.string().trim().max(100).optional(),
  ctaLinkSecondary: z.string().trim().max(500).optional(),
  comparisonTable: z.array(z.object({
    term: z.string().trim().max(200),
    val1: z.string().trim().max(500),
    val2: z.string().trim().max(500)
  })).optional(),
  approvedForPublication: z.boolean().default(false).optional()
}).strict();

export const leadStatusSchema = z.enum([
  "New",
  "In progress",
  "In Progress",
  "Contacted",
  "Won",
  "Lost",
  "Closed",
  "Spam"
]);

export const leadCreationSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please enter a valid email address").max(254),
  phone: z.string().trim().max(50).optional().default(""),
  company: z.string().trim().max(150).optional().default(""),
  businessName: z.string().trim().max(150).optional().default(""),
  website: z.string().trim().max(500).optional().default(""),
  industry: z.string().trim().max(150).optional().default(""),
  businessType: z.string().trim().max(150).optional().default(""),
  location: z.string().trim().max(150).optional().default(""),
  websiteNeeded: z.string().trim().max(150).optional().default(""),
  service: z.string().trim().max(150).optional().default(""),
  message: z.string().trim().max(5000).optional().default("Inquiry logged via Admin CRM."),
  status: leadStatusSchema.optional().default("New"),
  owner: z.string().trim().max(100).optional().default(""),
  notes: z.string().trim().max(5000).optional().default(""),
  nextAction: z.string().trim().max(500).optional().default(""),
  nextActionDate: z.string().trim().max(50).optional().default(""),
  followUpDate: z.string().trim().max(50).optional().default(""),
  source: z.string().trim().max(100).optional().default("manual"),
  sourcePage: z.string().trim().max(1000).optional().default("/admin/leads")
});

export const leadUpdateSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().max(50).optional(),
  company: z.string().trim().max(150).optional(),
  businessName: z.string().trim().max(150).optional(),
  website: z.string().trim().max(500).optional(),
  websiteNeeded: z.string().trim().max(150).optional(),
  service: z.string().trim().max(150).optional(),
  industry: z.string().trim().max(150).optional(),
  businessType: z.string().trim().max(150).optional(),
  location: z.string().trim().max(150).optional(),
  message: z.string().trim().max(5000).optional(),
  status: leadStatusSchema.optional(),
  owner: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(5000).optional(),
  nextAction: z.string().trim().max(500).optional(),
  nextActionDate: z.string().trim().max(50).optional(),
  followUpDate: z.string().trim().max(50).optional(),
  dateSubmitted: z.string().trim().max(50).optional(),
  createdAt: z.string().trim().max(50).optional(),
  updatedAt: z.string().trim().max(50).optional(),
  selectedPlan: z.string().trim().max(100).optional(),
  selectedTemplate: z.string().trim().max(100).optional(),
  source: z.string().trim().max(100).optional(),
  sourcePage: z.string().trim().max(1000).optional()
}).partial();

export const settingsSchema = z.object({
  websiteName: z.string().trim().max(100),
  whatsappNumber: z.string().trim().max(30).nullable().optional().or(z.literal("")),
  contactEmail: z.string().trim().email().max(150),
  mainWebsiteUrl: z.string().trim().max(250),
  waasPlatformUrl: z.string().trim().max(250),
  monthlyLeadTarget: z.string().trim().max(10),
  exitIntentEnabled: z.boolean(),
  exitIntentValue: z.string().trim().max(100),
  exitIntentNiches: z.string().trim().max(500),
  liveNotificationEnabled: z.boolean(),
  liveNotificationInterval: z.string().trim().max(10),
  whatsappTemplate: z.string().trim().max(1000),
  metaTitle: z.string().trim().max(200),
  metaDescription: z.string().trim().max(500),
  bookingUrl: z.string().trim().max(500).optional()
}).passthrough();

export const insightSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(5).max(250),
  category: z.string().trim().max(100),
  date: z.string().trim().max(50),
  image: z.string().trim().url().max(1000),
  author: z.string().trim().max(100),
  readTime: z.string().trim().max(50),
  markdown: z.string().trim().max(20000),
  checklist: z.array(z.string().trim().max(500)).max(20),
  approvedForPublication: z.boolean().default(false).optional()
}).strict();

export const testimonialSchema = z.object({
  id: z.string().optional(),
  clientName: z.string().trim().min(2).max(150),
  company: z.string().trim().max(150).optional(),
  role: z.string().trim().max(150).optional(),
  quote: z.string().trim().min(20).max(2000),
  imageUrl: z.string().url().optional().or(z.literal("")),
  projectId: z.string().optional(),
  displayOrder: z.number().int().default(0),
  published: z.boolean().default(false),
  approvedForPublication: z.boolean().default(false),
  /** Internal-only reference to written client permission. Never included in public testimonial output. */
  publicationEvidence: z.string().trim().max(500).default(""),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional()
}).strict();


export const publicPortfolioItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  industry: z.string(),
  category: z.string(),
  classification: z.enum(["Client Project", "Internal Product", "Internal Demo", "Concept Project", "Template", "Redesign Exercise", "Starting Direction"]),
  year: z.string(),
  description: z.string(),
  image: httpsUrl,
  displayOrder: z.number().int().default(100),
  mobileImage: z.string().default(""),
  galleryImages: z.array(httpsUrl).max(8).default([]),
  serviceType: z.enum(["managed", "wordpress"]).default("managed"),
  ctaLabel: z.string().default(""),
  ctaUrl: z.string().default(""),
  featured: z.boolean().default(false),
  results: z.array(z.object({ label: z.string(), value: z.string() })).max(10).default([]),
  challenge: z.string(),
  solution: z.string(),
  tags: z.array(z.string()).default([]),
  caseStudyUrl: z.string(),
  projectUrl: z.string(),
  pages: z.array(z.string()).default([]),
  style: z.string(),
  location: z.string(),
  primary: z.string(),
  accent: z.string()
}).strict();

export const publicTestimonialSchema = z.object({
  id: z.string(),
  clientName: z.string(),
  company: z.string().optional(),
  role: z.string().optional(),
  quote: z.string(),
  imageUrl: z.string().optional(),
  projectId: z.string().optional(),
  displayOrder: z.number().int()
});
