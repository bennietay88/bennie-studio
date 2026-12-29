/**
 * Public custom-site offer catalogue.
 * MYR and USD are separate guide-price books, not automatic FX conversions.
 * All prices are indicative starting/range references for written quotations.
 */
export type CustomServiceMarket = "MY" | "INTL";
export type CustomServicePrice = { from?: number; to?: number; plus?: boolean; quoteOnly?: boolean };
export type CustomServiceId =
  | "workflow-automation"
  | "crm-integration"
  | "site-redesign"
  | "wordpress-setup"
  | "landing-page" | "homepage-redesign" | "content-updates" | "contact-form-setup"
  | "mobile-improvements" | "analytics-setup" | "enquiry-dashboard" | "wordpress-migration"
  | "business-website" | "premium-wordpress" | "cms-crm-website" | "custom-business-app" | "online-store"
  | "website-maintenance" | "website-management" | "crm-analytics-support";
export type CustomService = {
  id: CustomServiceId;
  name: string;
  summary: string;
  scope: string[];
  prices: Record<CustomServiceMarket, CustomServicePrice>;
  quotePackage?: "landing" | "corporate" | "ecommerce" | "brand" | "growth" | "online-store";
};

export const quickJobServices: CustomService[] = [
  { id: "landing-page", name: "Landing page", summary: "A focused campaign or service page on your existing website, with one offer and one next step.", scope: ["One conversion-focused page", "Mobile layout and one primary call to action", "Basic page-level SEO checks"], prices: { MY: { from: 650, to: 1500 }, INTL: { from: 200 } } },
  { id: "homepage-redesign", name: "Homepage redesign", summary: "Improve the first impression, message hierarchy and route to enquiry on an existing site.", scope: ["Homepage structure and visual refresh", "Primary message and call-to-action refinement", "Responsive review"], prices: { MY: { from: 650, to: 1250 }, INTL: { from: 250 } } },
  { id: "content-updates", name: "Website content updates", summary: "Make a defined set of text, image or section updates without rebuilding the whole website.", scope: ["Agreed content changes", "Existing layout and components retained", "One review pass"], prices: { MY: { from: 350, to: 850 }, INTL: { from: 100 } } },
  { id: "contact-form-setup", name: "Contact form setup", summary: "Add or repair an enquiry form and verify its submission and notification path.", scope: ["One standard enquiry form", "Recipient and confirmation setup", "Real submission test"], prices: { MY: { from: 450, to: 1050 }, INTL: { from: 100 } } },
  { id: "mobile-improvements", name: "Mobile layout improvements", summary: "Fix priority mobile layout, spacing, navigation or interaction issues on an existing site.", scope: ["Agreed set of mobile fixes", "Responsive checks on agreed pages", "No full redesign"], prices: { MY: { from: 450, to: 1250 }, INTL: { from: 150 } } },
  { id: "analytics-setup", name: "Analytics setup", summary: "Set up or repair agreed analytics and key enquiry events.", scope: ["One analytics property or tag setup", "Agreed key conversion events", "Test event verification"], prices: { MY: { from: 650, to: 1250 }, INTL: { from: 150 } } },
  { id: "enquiry-dashboard", name: "Website enquiry dashboard", summary: "Give the owner a clearer view of submitted enquiries and agreed lead events.", scope: ["Agreed enquiry source and fields", "Simple dashboard or reporting view", "Access and handover notes"], prices: { MY: { from: 1050, to: 2100 }, INTL: { from: 350 } } },
  { id: "wordpress-migration", name: "WordPress migration", summary: "Move an agreed set of pages or posts into WordPress with basic content checks.", scope: ["Content and URL scope agreed first", "Structured page or post migration", "Spot-check migrated content"], prices: { MY: { from: 850, to: 2100 }, INTL: { from: 250 } } },
  { id: "wordpress-setup", name: "WordPress setup", summary: "Install WordPress on a compatible host and configure the basic site settings.", scope: ["Confirm the task and test the result"], prices: { MY: { quoteOnly: true }, INTL: { from: 150 } } },
  { id: "site-redesign", name: "Website redesign", summary: "Refresh the layout and navigation of an agreed set of existing pages.", scope: ["Confirm the task and test the result"], prices: { MY: { quoteOnly: true }, INTL: { from: 500 } } },
  { id: "crm-integration", name: "CRM integration", summary: "Connect one enquiry form to an existing CRM and test how new leads arrive.", scope: ["Confirm the task and test the result"], prices: { MY: { quoteOnly: true }, INTL: { from: 500 } } },
  { id: "workflow-automation", name: "Workflow automation", summary: "Automate one agreed handoff, such as turning a new enquiry into a follow-up task.", scope: ["Confirm the task and test the result"], prices: { MY: { quoteOnly: true }, INTL: { from: 750 } } },
];

export const mainProjectServices: CustomService[] = [
  { id: "business-website", name: "Business website", summary: "A professional business website for a service firm that needs a clearer offer, stronger trust and a better enquiry journey.", scope: ["Business and buyer discovery", "Page structure, design and WordPress build", "Enquiry path, responsive review and handover"], prices: { MY: { from: 3800, to: 6300 }, INTL: { from: 1500 } }, quotePackage: "brand" },
  { id: "premium-wordpress", name: "Premium WordPress website", summary: "A more distinctive website with deeper content, stronger visual direction and more room for service journeys.", scope: ["Expanded content architecture", "Premium design and responsive implementation", "Analytics and conversion planning"], prices: { MY: { from: 5800, to: 10500 }, INTL: { from: 2500 } }, quotePackage: "growth" },
  { id: "cms-crm-website", name: "Website + CMS + CRM", summary: "A business website connected to structured enquiry handling and agreed customer follow-up workflows.", scope: ["WordPress CMS and editable content", "Agreed enquiry capture and CRM integration", "Data-flow testing and owner handover"], prices: { MY: { from: 10500, to: 18900 }, INTL: { from: 3500 } } },
  { id: "custom-business-app", name: "Custom business application", summary: "A purpose-built internal or customer-facing system for workflows that go beyond a standard website.", scope: ["Discovery and technical feasibility", "Written functional scope and milestones", "Application build, QA and deployment plan"], prices: { MY: { from: 14700, to: 25200, plus: true }, INTL: { from: 5000 } } },
  { id: "online-store", name: "WooCommerce online store", summary: "A tailored product catalogue, checkout and fulfilment journey for a business selling online.", scope: ["Catalogue and shopping-flow planning", "Payment, shipping and tax requirements review", "Store build, test and owner handover"], prices: { MY: { from: 7800, plus: true }, INTL: { from: 3000 } }, quotePackage: "online-store" },
];

export const recurringServices: CustomService[] = [
  { id: "website-maintenance", name: "Website maintenance", summary: "Keep an existing WordPress site updated, backed up and checked.", scope: ["Agreed WordPress, theme and plugin update checks", "Backup and basic availability checks", "Monthly maintenance summary"], prices: { MY: { from: 350, to: 650 }, INTL: { from: 79 } } },
  { id: "website-management", name: "Website management", summary: "Ongoing website care with agreed routine content and operational updates.", scope: ["Maintenance checks", "Defined allowance for small content updates", "Monthly analytics and activity review"], prices: { MY: { from: 650, to: 1250 }, INTL: { from: 149 } } },
  { id: "crm-analytics-support", name: "CRM and analytics support", summary: "Keep enquiry tracking, CRM hand-offs and reporting useful after launch.", scope: ["Agreed CRM and form-flow health checks", "Analytics and conversion-event review", "Prioritised improvement list each month"], prices: { MY: { from: 850, to: 1650 }, INTL: { from: 299 } } },
];

export const customServiceGroups = [
  { id: "quick-jobs", title: "Quick jobs", description: "Focused improvements to an existing website when you do not need a full rebuild.", services: quickJobServices },
  { id: "main-projects", title: "Main projects", description: "A complete website or application, planned around your business and approved scope.", services: mainProjectServices },
  { id: "recurring-support", title: "Recurring support", description: "Ongoing care for accepted custom WordPress projects and compatible existing sites.", services: recurringServices },
] as const;

const allServices = [...quickJobServices, ...mainProjectServices, ...recurringServices];
export function getCustomServiceInterest(value: unknown): CustomService | null {
  if (typeof value !== "string") return null;
  return allServices.find((service) => service.id === value) || null;
}

function groupedNumber(value: number): string { return value.toLocaleString("en-US"); }
export function formatCustomServicePrice(service: CustomService, market: CustomServiceMarket): string {
  const price = service.prices[market];
  const prefix = market === "MY" ? "RM " : "$";
  if (price.quoteOnly) return market === "MY" ? "MYR quotation" : "USD quotation";
  if (price.from === undefined) return market === "MY" ? "MYR quotation" : "USD quotation";
  const from = prefix + groupedNumber(price.from);
  if (price.to !== undefined) return from + "–" + prefix + groupedNumber(price.to) + (price.plus ? "+" : "");
  return "From " + from + (price.plus ? "+" : "");
}

export function customServiceQuotePath(serviceId: unknown, market: CustomServiceMarket): string | null {
  const service = getCustomServiceInterest(serviceId);
  if (!service) return null;
  const params = new URLSearchParams({
    product: "custom-wordpress",
    market: market === "MY" ? "MY" : "INTL",
    source: "custom-websites",
    service: service.id,
  });
  if (service.quotePackage) params.set("package", service.quotePackage);
  return "/book-demo?" + params.toString();
}