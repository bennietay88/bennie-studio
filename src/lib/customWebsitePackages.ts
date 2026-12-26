export type PackageId = "landing" | "corporate" | "ecommerce";
export type PaymentPlan = "full" | "deposit";

export const packages = {
  landing: { id: "landing", name: "Landing Page", price: 800, displayPrice: "RM 800", description: "A complete one-page WordPress website for a business with one main offer and one clear next step.", pages: "1 page · up to 7 core sections", pageLimit: 1, sectionLimit: 7, products: 0, productLimit: 0, allowDeposit: true, depositPercentage: 50, fullPaymentDiscountPercentage: 0, hosting: "1 year basic hosting included", hostingMonths: 12, maintenance: "", maintenanceMonths: 0, revisions: 2, turnaround: "First draft targeted in 1–2 working days", targetFirstDraftDays: 2, domainIncluded: true, sslIncluded: true, backupIncluded: true, backupFrequency: "automatic", seoSetupIncluded: true, whatsappIncluded: true, enquiryFormIncluded: true, wordpressEditable: true, features: ["One professional page · up to 7 sections", "WhatsApp + enquiry form", "WordPress editing", "Basic Google-ready SEO", "Mobile responsive + standard SSL", "Automatic backups", "Eligible .com domain for the first year", "1 year hosting · 2 revision rounds"] },
  corporate: { id: "corporate", name: "Business Website", price: 1500, displayPrice: "RM 1,500", description: "A clear, professional multi-page website for businesses ready to explain several services properly.", pages: "5 core pages included", pageLimit: 5, sectionLimit: null, products: 0, productLimit: 0, allowDeposit: true, depositPercentage: 50, fullPaymentDiscountPercentage: 5, hosting: "1 year basic hosting included", hostingMonths: 12, maintenance: "3 months technical maintenance", maintenanceMonths: 3, revisions: 2, turnaround: "Structured multi-page website", targetFirstDraftDays: 5, domainIncluded: true, sslIncluded: true, backupIncluded: true, backupFrequency: "automatic", seoSetupIncluded: true, whatsappIncluded: true, enquiryFormIncluded: true, wordpressEditable: true, features: ["Everything in Website Launch, plus…", "5 complete core pages", "More room for services, About and proof", "3 months technical maintenance", "50% deposit or 5% full-payment saving"] },
  ecommerce: { id: "ecommerce", name: "WooCommerce Store", price: 3000, displayPrice: "RM 3,000", description: "Everything needed for a proper small online store, without a large custom-commerce project.", pages: "Storefront and supporting pages", pageLimit: null, sectionLimit: null, products: 20, productLimit: 20, allowDeposit: true, depositPercentage: 50, fullPaymentDiscountPercentage: 5, hosting: "1 year basic hosting included", hostingMonths: 12, maintenance: "3 months technical maintenance", maintenanceMonths: 3, revisions: 2, turnaround: "Standard WooCommerce setup", targetFirstDraftDays: 7, domainIncluded: true, sslIncluded: true, backupIncluded: true, backupFrequency: "automatic", seoSetupIncluded: true, whatsappIncluded: true, enquiryFormIncluded: true, wordpressEditable: true, features: ["Everything needed for a proper online store", "Up to 20 products", "Payment + shipping setup", "WooCommerce store editing", "3 months technical maintenance", "50% deposit or 5% full-payment saving"] },
} as const;

export type PackageConfig = (typeof packages)[PackageId];
export type PackageSnapshot = {
  id: PackageId;
  name: string;
  price: number;
  currency: "MYR";
  pageLimit: number | null;
  sectionLimit: number | null;
  productLimit: number | null;
  revisionRounds: number;
  hostingMonths: number;
  domainIncluded: boolean;
  sslIncluded: boolean;
  backupIncluded: boolean;
  backupFrequency: string | null;
  seoSetupIncluded: boolean;
  whatsappIncluded: boolean;
  enquiryFormIncluded: boolean;
  wordpressEditable: boolean;
  maintenanceMonths: number;
  targetFirstDraftDays: number;
};
export function packageSnapshot(packageId: PackageId): PackageSnapshot {
  const item = packages[packageId];
  return { id: packageId, name: item.name, price: item.price, currency: "MYR", pageLimit: item.pageLimit, sectionLimit: item.sectionLimit, productLimit: item.productLimit, revisionRounds: item.revisions, hostingMonths: item.hostingMonths, domainIncluded: item.domainIncluded, sslIncluded: item.sslIncluded, backupIncluded: item.backupIncluded, backupFrequency: item.backupFrequency, seoSetupIncluded: item.seoSetupIncluded, whatsappIncluded: item.whatsappIncluded, enquiryFormIncluded: item.enquiryFormIncluded, wordpressEditable: item.wordpressEditable, maintenanceMonths: item.maintenanceMonths, targetFirstDraftDays: item.targetFirstDraftDays };
}
export const packageList = Object.values(packages);
export const packageNames: Record<PackageId, string> = Object.fromEntries(packageList.map((item) => [item.id, item.name])) as Record<PackageId, string>;
export const priceMap: Record<PackageId, number> = Object.fromEntries(packageList.map((item) => [item.id, item.price])) as Record<PackageId, number>;
export function firstDraftLabel(packageId: PackageId) {
  const days = packages[packageId].targetFirstDraftDays;
  return packageId === "landing" ? `First draft targeted within 1–${days} working days after payment and complete business information` : `First draft targeted within ${days} working days after payment and complete business information`;
}

export function paymentQuote(packageId: PackageId, paymentPlan: PaymentPlan) {
  const item = packages[packageId];
  if (paymentPlan === "deposit" && !item.allowDeposit) throw new Error("This package requires full payment.");
  const baseAmount = item.price * 100;
  const discountAmount = paymentPlan === "full" ? Math.round(baseAmount * item.fullPaymentDiscountPercentage / 100) : 0;
  const totalPayable = baseAmount - discountAmount;
  const initialPaymentAmount = paymentPlan === "deposit" ? Math.round(baseAmount * item.depositPercentage / 100) : totalPayable;
  return { baseAmount, initialPaymentAmount, discountAmount, totalPayable, balanceDue: totalPayable - initialPaymentAmount };
}

export function recommendPackage(input: { businessCategory?: string; websiteGoal?: string; offerSummary?: string; packageNeed?: string }) {
  if (input.packageNeed === "ecommerce") return "ecommerce" as const;
  if (input.packageNeed === "corporate") return "corporate" as const;
  if (input.packageNeed === "landing") return "landing" as const;
  const text = [input.businessCategory, input.websiteGoal, input.offerSummary].filter(Boolean).join(" ").toLowerCase();
  const serviceContext = /\b(?:we|i|our company|our team)\b[\s\S]{0,12}\b(?:help|provide|offer|do|deliver|manage|market|serve|support|create)\b[\s\S]{0,70}\b(?:online stores?|e-?commerce (?:businesses?|companies?)|shops?|retailers?)\b/.test(text);
  const explicitNonTransactional = /\b(?:don['’]?t|do not|doesn['’]?t|does not|no|without)\b[\s\S]{0,45}\b(?:sell|selling|buy|purchase|order|e-?commerce|online payments?|online checkout|shopping cart)\b/.test(text)
    || /\b(?:catalog(?:ue)?|information|enquir(?:y|ies))\s+only\b/.test(text)
    || /\bcustomers?\s+(?:contact|message)\s+us\s+on\s+whatsapp\b/.test(text)
    || /\bcustomers?\s+order\s+(?:by|via|on)\s+whatsapp\b/.test(text)
    || /\bcustomers?\s+order\s+offline\b/.test(text);
  const transactionalIntent = /\bsell(?:ing)?\b[\s\S]{0,45}\b(?:products?|items?|goods?|candles?)\b[\s\S]{0,24}\b(?:online|on (?:our|the) website|through (?:our|the) website)\b/.test(text)
    || /\b(?:customers?|clients?)\b[\s\S]{0,35}\b(?:buy|purchase|order)\b[\s\S]{0,35}\b(?:online|through (?:our|the) website|on (?:our|the) website)\b/.test(text)
    || /\b(?:accept|take|receive|process)\b[\s\S]{0,25}\bonline payments?\b/.test(text)
    || /\bshopping cart\b|\bonline checkout\b|\bwoocommerce\b|\be-?commerce\b|\bonline ordering\b/.test(text);
  if (!explicitNonTransactional && !serviceContext && transactionalIntent) return "ecommerce" as const;
  if (/several services|multiple services|company website|corporate|professional services|multiple pages|\bteam\b|portfolio|case studies|company information/.test(text)) return "corporate" as const;
  return "landing" as const;
}

export function normalizeContact(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return { type: "invalid" as const, value: "" };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return { type: "email" as const, value: trimmed.toLowerCase() };
  const digits = trimmed.replace(/[^0-9]/g, "");
  const malaysiaDigits = digits.startsWith("0") ? `60${digits.slice(1)}` : digits;
  if (/^60(?:1[0-9]|[3-9])[0-9]{7,8}$/.test(malaysiaDigits)) return { type: "whatsapp" as const, value: malaysiaDigits };
  return { type: "invalid" as const, value: "" };
}

/** Sales recommendation covers every published offer without changing legacy CRM package IDs. */
export type CommercialOfferId = PackageId | "shopify" | "brand" | "growth" | "online-store";
export function recommendCommercialOffer(input: Parameters<typeof recommendPackage>[0]):CommercialOfferId {
 const selected=input.packageNeed;
 if(selected==="shopify"||selected==="brand"||selected==="growth"||selected==="online-store")return selected;
 return recommendPackage(input);
}

/** Non-binding lead intake reference. Accepted quotes and settlements must use a
 * server-side immutable agreement, not a current catalogue or a client total. */
export function customProjectQuoteInterest(input: { selectedProduct?: unknown; market?: unknown; customPackage?: unknown; customPaymentPlan?: unknown }) {
  if (input.selectedProduct !== "custom-wordpress" || input.market !== "MY") return null;
  const packageId = input.customPackage;
  if (packageId !== "landing" && packageId !== "corporate" && packageId !== "ecommerce") return null;
  const plan = input.customPaymentPlan;
  if (plan !== "full" && plan !== "deposit") return null;
  return { packageId, paymentPlan: plan, currency: "MYR" as const, nonBinding: true as const, ...paymentQuote(packageId, plan) };
}
