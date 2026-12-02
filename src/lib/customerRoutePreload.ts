// Prefetch code only, not customer data. Actual route gates still authorize rendering.
type Loader = () => Promise<unknown>;
const loaders: Record<string, Loader> = {
  "/dashboard": () => import("../components/DashboardOverview"),
  "/dashboard/my-website": () => import("../components/MyWebsitePage"),
  "/dashboard/websites": () => import("../components/WebsitePortfolio"),
  "/dashboard/leads": () => import("../components/LeadCRM"),
  "/dashboard/appointments": () => import("../components/Appointments"),
  "/dashboard/update-requests": () => import("../components/MonthlyUpdateRequests"),
  "/dashboard/support": () => import("../components/Support"),
  "/dashboard/profile": () => import("../components/Profile"),
  "/dashboard/billing": () => import("../components/Billing"),
  "/dashboard/approvals": () => import("../components/CustomerApprovals"),
};
const attempted = new Set<string>();
let active = false;
export function canPreloadCustomerRoute(connection?: {saveData?: boolean; effectiveType?: string}) {
  return !connection?.saveData && !["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "");
}
export function preloadCustomerRoute(path: string) {
  if (typeof navigator === "undefined" || !canPreloadCustomerRoute((navigator as Navigator & {connection?: {saveData?: boolean;effectiveType?: string}}).connection)) return;
  if (active || attempted.size >= 4 || attempted.has(path) || !Object.hasOwn(loaders,path)) return;
  active = true;
  attempted.add(path);
  void loaders[path]().then(() => { active = false; }, () => { active = false; attempted.delete(path); });
}
