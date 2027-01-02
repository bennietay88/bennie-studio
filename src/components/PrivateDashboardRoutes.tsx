import { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { LoadingFallback } from "./LoadingFallback";
import { lazy } from "../lib/lazyRoute";
const Profile = lazy(() =>
  import("./Profile").then((m) => ({ default: m.Profile })),
);
const AccountSecurity = lazy(() =>
  import("./AccountSecurity").then((m) => ({ default: m.AccountSecurity })),
);
const DashboardOverview = lazy(() => import("./DashboardOverview"));
const CustomerGrowthHome = lazy(() => import("./CustomerGrowthHome"));
const SuperAdminDashboard = lazy(
  () => import("./SuperAdminDashboard"),
);
const LeadCRM = lazy(() =>
  import("./LeadCRM").then((m) => ({ default: m.LeadCRM })),
);
const Appointments = lazy(() =>
  import("./Appointments").then((m) => ({
    default: m.Appointments,
  })),
);
const WebsiteEditor = lazy(() =>
  import("./WebsiteEditor").then((m) => ({
    default: m.WebsiteEditor,
  })),
);
const WebsitePortfolio = lazy(() => import("./WebsitePortfolio"));
const WebsitePortfolioEditor = lazy(() => import("./WebsitePortfolioEditor"));
const PoliciesCMS = lazy(() =>
  import("./PoliciesCMS").then((m) => ({ default: m.PoliciesCMS })),
);
const Billing = lazy(() =>
  import("./Billing").then((m) => ({ default: m.Billing })),
);
const BusinessSettings = lazy(() =>
  import("./BusinessSettings").then((m) => ({
    default: m.BusinessSettings,
  })),
);
const Support = lazy(() =>
  import("./Support").then((m) => ({ default: m.Support })),
);
const IndustryContentManager = lazy(() =>
  import("./IndustryContentManager").then((m) => ({
    default: m.IndustryContentManager,
  })),
);
const ReviewManagement = lazy(() =>
  import("./ReviewManagement").then((m) => ({
    default: m.ReviewManagement,
  })),
);
const LocalSeoDashboard = lazy(() => import("./LocalSeoDashboard"));
const MarketingHub = lazy(() =>
  import("./MarketingHub").then((m) => ({ default: m.MarketingHub })),
);
const BlogCMS = lazy(() =>
  import("./BlogCMS").then((m) => ({ default: m.BlogCMS })),
);
const FunnelsDashboard = lazy(() =>
  import("./funnels/FunnelsDashboard").then((m) => ({ default: m.FunnelsDashboard })),
);
const FunnelPlansPortal = lazy(() =>
  import("./funnels/FunnelPlansPortal").then((m) => ({ default: m.FunnelPlansPortal })),
);
const FunnelWorkspace = lazy(() =>
  import("./funnels/FunnelWorkspace").then((m) => ({ default: m.FunnelWorkspace })),
);
const MonthlyUpdateRequests = lazy(() => import("./MonthlyUpdateRequests"));
const TeamManagement = lazy(() => import("./TeamManagement"));
const AffiliateDashboard = lazy(() =>
  import("./AffiliateDashboard").then((m) => ({
    default: m.AffiliateDashboard,
  })),
);
const DashboardLayout = lazy(() =>
  import("./DashboardLayout").then((m) => ({ default: m.DashboardLayout })),
);
const FeatureGate = lazy(() =>
  import("./FeatureGate").then((m) => ({ default: m.FeatureGate })),
);
const ProtectedRoute = lazy(() =>
  import("./ProtectedRoute").then((m) => ({ default: m.ProtectedRoute })),
);
const BusinessDashboard = lazy(() =>
  import("./BusinessDashboard").then((m) => ({ default: m.BusinessDashboard })),
);
const FeatureTour = lazy(() =>
  import("./FeatureTour").then((m) => ({ default: m.FeatureTour })),
);
const CustomerOnboardingPage = lazy(() =>
  import("./CustomerOnboardingPage").then((m) => ({ default: m.CustomerOnboardingPage })),
);
const SEOSetupGuide = lazy(() =>
  import("./SEOSetupGuide").then((m) => ({ default: m.SEOSetupGuide })),
);
const TemplateMarketplace = lazy(() =>
  import("./TemplateMarketplace").then((m) => ({ default: m.TemplateMarketplace })),
);
const SystemStatusPage = lazy(() =>
  import("./SystemStatusPage").then((m) => ({ default: m.SystemStatusPage })),
);
const CustomerApprovals = lazy(() =>
  import("./CustomerApprovals").then((m) => ({ default: m.CustomerApprovals })),
);
const MyWebsitePage = lazy(() =>
  import("./MyWebsitePage").then((m) => ({ default: m.MyWebsitePage })),
);
const SeoGrowthWorkspace = lazy(() => import("../modules/seo/components/SeoGrowthWorkspace"));

export function CustomerDashboardRoute(){
  const {profile,logout}=useAuth();
  return (<ProtectedRoute
                    allowedRoles={[
                      "business_admin",
                      "client",
                      "affiliate",
                      "staff",
                    ]}
                  >
                    <BusinessDashboard>
                      <DashboardLayout
                        role={profile?.role as any}
                        onLogout={logout}
                      >
                        <FeatureTour />
                        <Suspense fallback={<LoadingFallback />}>
                          <Routes>
                            <Route
                              path=""
                              element={
                                profile?.role === "affiliate" ? (
                                  <AffiliateDashboard />
                                ) : (
                                  <CustomerGrowthHome key={`${profile?.uid ?? ""}:${profile?.businessId ?? ""}`} />
                                )
                              }
                            />
                            <Route
                              path="my-website"
                              element={<MyWebsitePage />}
                            />
                            <Route
                              path="insights"
                              element={
                                <ProtectedRoute allowedRoles={["business_admin", "staff", "client"]}>
                                  <DashboardOverview key={`${profile?.uid ?? ""}:${profile?.businessId ?? ""}`} />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="leads"
                              element={
                                <FeatureGate featureId="lead_crm">
                                  <LeadCRM />
                                </FeatureGate>
                              }
                            />
                            <Route
                              path="appointments"
                              element={
                                <FeatureGate featureId="booking">
                                  <Appointments />
                                </FeatureGate>
                              }
                            />
                            <Route path="products" element={<Navigate to="/dashboard" replace />} />
                            <Route
                              path="industry-content"
                              element={
                                <FeatureGate featureId="industry_content">
                                  <IndustryContentManager />
                                </FeatureGate>
                              }
                            />
                            <Route path="chatbot" element={<Navigate to="/dashboard" replace />} />
                            <Route
                              path="ai-usage"
                              element={<Navigate to="/dashboard" replace />}
                            />
                            <Route
                              path="onboarding"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <CustomerOnboardingPage />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="seo-domain"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <SEOSetupGuide />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="local-seo"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <FeatureGate featureId="local_seo_geo" marketingCapabilityId="localSeo">
                                    <LocalSeoDashboard />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="seo/*"
                              element={
                                <ProtectedRoute allowedRoles={["business_admin", "staff"]}>
                                  <FeatureGate featureId="advanced_seo" marketingCapabilityId="seoAudit">
                                    <SeoGrowthWorkspace />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="update-requests"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin", "staff", "client"]}
                                >
                                  <MonthlyUpdateRequests />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="marketplace"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <TemplateMarketplace />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="status"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin", "staff"]}
                                >
                                  <SystemStatusPage />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="approvals"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin", "staff", "client"]}
                                >
                                  <CustomerApprovals />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="reviews"
                              element={
                                <FeatureGate featureId="review_management" marketingCapabilityId="reviews">
                                  <ReviewManagement />
                                </FeatureGate>
                              }
                            />
                            <Route
                              path="team"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <TeamManagement />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="affiliates"
                              element={<AffiliateDashboard />}
                            />
                            <Route
                              path="affiliate/dashboard"
                              element={<AffiliateDashboard />}
                            />
                            <Route path="automations" element={<Navigate to="/dashboard" replace />} />
                            <Route
                              path="funnels"
                              element={
                                <ProtectedRoute allowedRoles={["business_admin", "staff", "client"]}>
                                  <FeatureGate featureId="sales_funnels">
                                    <FunnelsDashboard />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="funnels/plans"
                              element={<ProtectedRoute allowedRoles={["business_admin"]}>{import.meta.env.VITE_UNIFIED_FUNNEL_TIERS_ENABLED === "true" ? <FunnelPlansPortal /> : <Navigate to="/dashboard/funnels" replace />}</ProtectedRoute>}
                            />
                            <Route
                              path="funnel-addon"
                              element={<Navigate to="/dashboard/funnels/plans" replace />}
                            />
                            <Route
                              path="funnels/advanced"
                              element={<Navigate to="/dashboard/funnels" replace />}
                            />
                            <Route
                              path="funnels/:funnelId"
                              element={
                                <ProtectedRoute allowedRoles={["business_admin", "staff", "client"]}>
                                  <FeatureGate featureId="sales_funnels">
                                    <FunnelWorkspace />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="marketing-hub"
                              element={
                                <ProtectedRoute allowedRoles={["business_admin", "staff"]}>
                                  <MarketingHub />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="analytics"
                              element={
                                <FeatureGate featureId="analytics">
                                  <Navigate to="/dashboard" replace />
                                </FeatureGate>
                              }
                            />

                            {/* Business Admin Only Routes */}
                            <Route path="websites" element={<ProtectedRoute allowedRoles={["business_admin"]}><WebsitePortfolio /></ProtectedRoute>} />
                            <Route path="websites/:siteId" element={<ProtectedRoute allowedRoles={["business_admin"]}><FeatureGate featureId="ai_synthesis"><WebsitePortfolioEditor /></FeatureGate></ProtectedRoute>} />
                            <Route
                              path="website"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <FeatureGate featureId="ai_synthesis">
                                    <WebsiteEditor />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route path="website-editor" element={<Navigate to="/dashboard/website" replace />} />
                            <Route
                              path="website/regenerate"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <FeatureGate featureId="ai_synthesis">
                                    <WebsiteEditor forceShowGenerator={true} />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="templates"
                              element={<Navigate to="/dashboard/marketplace" replace />}
                            />
                            <Route
                              path="blog"
                              element={
                                <ProtectedRoute allowedRoles={["business_admin", "staff", "client"]}>
                                  <FeatureGate featureId="blog" marketingCapabilityId="blog">
                                    <BlogCMS />
                                  </FeatureGate>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="policies"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <PoliciesCMS />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="billing"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <Billing />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="settings"
                              element={
                                <ProtectedRoute
                                  allowedRoles={["business_admin"]}
                                >
                                  <BusinessSettings />
                                </ProtectedRoute>
                              }
                            />
                            <Route path="profile" element={<Profile />} />
                            <Route path="security" element={<AccountSecurity />} />
                            <Route path="support" element={<Support />} />
                            <Route
                              path="*"
                              element={<Navigate to="/dashboard" replace />}
                            />
                          </Routes>
                        </Suspense>
                      </DashboardLayout>
                    </BusinessDashboard>
                  </ProtectedRoute>);
}
export function AdminDashboardRoute(){
  const {profile,logout}=useAuth();
  return (<ProtectedRoute allowedRoles={["super_admin", "platform_staff"]}>
                    <DashboardLayout role={profile?.role as any} onLogout={logout}>
                      <Routes>
                        <Route path="security" element={<AccountSecurity />} />
                        <Route path="/*" element={<SuperAdminDashboard />} />
                      </Routes>
                    </DashboardLayout>
                  </ProtectedRoute>);
}

const BusinessOSRoutes=lazy(()=>import("../businessos/BusinessOSRoutes"));
export function BusinessOSRoute(){const {profile,logout}=useAuth();return <ProtectedRoute allowedRoles={["super_admin"]}><DashboardLayout role={profile?.role as any} onLogout={logout}><BusinessOSRoutes/></DashboardLayout></ProtectedRoute>;}
