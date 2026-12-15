/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import { Globe } from "lucide-react";
import { HelmetProvider, Helmet } from "react-helmet-async";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LoadingFallback } from "./components/LoadingFallback";
import "./styles/publicStartup.css";

import { classifyTenantHost } from "./lib/tenantDomains";
import { lazy } from "./lib/lazyRoute";
import { getPublicSiteConfig } from "./lib/publicSiteConfigCache";
import { publicRouteKind } from "./lib/publicRouteLoading";
import {
  notifyTrackingConsentChanged,
  readSalesTrackingConsent,
  SALES_CONSENT_KEY,
  SALES_CONSENT_VERSION,
  type SalesTrackingConsent,
  setPlatformTrackingContext,
} from "./lib/trackingConsent";

const loadRouteMotionProvider = () => import("./components/RouteMotionProvider");
const RouteMotionProvider = lazy(loadRouteMotionProvider);
const Toaster = lazy(() => import("./components/ui/sonner").then(m => ({default:m.Toaster})));
const CustomerDashboardRoute = lazy(() => import("./components/PrivateDashboardRoutes").then(m => ({default:m.CustomerDashboardRoute})));
const AdminDashboardRoute = lazy(() => import("./components/PrivateDashboardRoutes").then(m => ({default:m.AdminDashboardRoute})));

const AgencyMotionDirector = lazy(() => import("./components/AgencyMotionDirector").then((m) => ({ default: m.AgencyMotionDirector })));
const AgencyVisualDirector = lazy(() => import("./components/AgencyVisualDirector").then((m) => ({ default: m.AgencyVisualDirector })));
const AgencyCopyDirector = lazy(() => import("./components/AgencyCopyDirector").then((m) => ({ default: m.AgencyCopyDirector })));

// Route code and public data have independent lifecycles. Components render
// their local defaults immediately and subscribe to published content in effects.
const loadLandingPage = () => import("./components/BrandLedLandingPage");
const LandingPage = lazy(loadLandingPage);
const loadPersonalProfilePage = () => import("./components/PersonalProfilePage");
const PersonalProfilePage = lazy(loadPersonalProfilePage);
const LoginPage = lazy(() => import("./components/LoginPage"));
const loadOwnSalesSeoPage = () => import("./components/OwnSalesSeoPage");
const OwnSalesSeoPage = lazy(loadOwnSalesSeoPage);
const loadComparisonGuidePage = () => import("./components/ComparisonGuidePage");
const ComparisonGuidePage = lazy(loadComparisonGuidePage);
const loadPublicMarketingPages = () => import("./components/PublicMarketingPages");
const PublicMarketingPages = lazy(loadPublicMarketingPages);
const PublicPortfolioPage = PublicMarketingPages;
const loadUnifiedCommercial = () => import("./components/UnifiedCommercialPages");
const loadNativePortfolioDemo = () => import("./portfolio-native/NativePortfolioDemo");
const BusinessOSRoute=lazy(()=>import("./components/PrivateDashboardRoutes").then(m=>({default:m.BusinessOSRoute})));
const NativePortfolioDemo=lazy(loadNativePortfolioDemo);
const UnifiedPortfolio = lazy(() => loadUnifiedCommercial().then(m => ({default:m.UnifiedPortfolio})));
const UnifiedPortfolioStudy = lazy(() => loadUnifiedCommercial().then(m => ({default:m.UnifiedPortfolioStudy})));
const UnifiedPortfolioProject = lazy(() => loadUnifiedCommercial().then(m => ({default:m.UnifiedPortfolioProject})));
const CustomWebsiteServices = lazy(() => loadUnifiedCommercial().then(m => ({default:m.CustomWebsiteServices})));
const EcommerceServices = lazy(() => loadUnifiedCommercial().then(m => ({default:m.EcommerceServices})));
const AgencyPartners = lazy(() => loadUnifiedCommercial().then(m => ({default:m.AgencyPartners})));
const loadStudioCaseStudyDetail = () => import("./components/StudioCaseStudyDetail");
const StudioCaseStudyDetail = lazy(loadStudioCaseStudyDetail);
const loadStudioShowcaseLivePreview = () => import("./components/StudioShowcasePreviewRouter");
const StudioShowcaseLivePreview = lazy(loadStudioShowcaseLivePreview);
const DesignLab = lazy(() => import("./components/DesignLab"));
const DesignStudyPreview = lazy(() => import("./components/DesignLab").then(m => ({default:m.DesignStudyPreview})));
const loadPublicBlogPostPage = () => import("./components/PublicBlogPostPage");
const PublicBlogPostPage = lazy(loadPublicBlogPostPage);
const loadPublicResourceArticlePage = () => import("./components/PublicResourceArticlePage");
const PublicResourceArticlePage = lazy(loadPublicResourceArticlePage);
const loadWaasSamplePage = () => import("./components/WaasSamplePage");
const WaasSamplePage = lazy(loadWaasSamplePage);
const loadBookDemo = () => import("./components/BookDemo");
const BookDemo = lazy(loadBookDemo);
const ManageCallBooking = lazy(() => import("./components/ManageCallBooking"));
const PublicProposalPage = lazy(() => import("./components/PublicProposalPage"));
const ProspectPreviewPage = lazy(() => import("./components/ProspectPreviewPage"));
const AccountWebsitePreview = lazy(() => import("./components/AccountWebsitePreview"));
const ForgotPasswordPage = lazy(
  () => import("./components/ForgotPasswordPage"),
);
const ResetPasswordPage = lazy(() => import("./components/ResetPasswordPage"));
const ComingSoonPage = lazy(() => import("./components/ComingSoonPage"));


const PublicFunnelPage = lazy(() =>
  import("./components/funnels/PublicFunnelPage").then((m) => ({ default: m.PublicFunnelPage })),
);
const AffiliateJoinPage = lazy(() => import("./components/AffiliateJoinPage"));
const AffiliateAuthPage = lazy(() => import("./components/AffiliateAuthPage"));
const PolicyPage = lazy(() =>
  import("./components/Policies").then((m) => ({ default: m.PolicyPage })),
);
const WebsiteRenderer = lazy(() =>
  import("./components/WebsiteRenderer").then((m) => ({
    default: m.WebsiteRenderer,
  })),
);

import { useTrafficTracker } from "./hooks/useTrafficTracker";

const PublicNotFoundPage = lazy(() => import("./components/PublicNotFoundPage"));
const DemoModePage = lazy(() =>
  import("./components/DemoModePage").then((m) => ({ default: m.DemoModePage })),
);
const CheckoutStatusPage = lazy(() =>
  import("./components/CheckoutStatusPage").then((m) => ({ default: m.CheckoutStatusPage })),
);

function TrafficTracker({ settings }: { settings: any }) {
  useTrafficTracker({ settings, privateRoutePrefixes: PRIVATE_ROUTE_PREFIXES });
  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();

  React.useLayoutEffect(() => {
    // A route change must not inherit the document's smooth anchor scrolling.
    if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}

const PRIVATE_ROUTE_PREFIXES = [
  "/businessos",
  "/admin",
  "/dashboard",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/checkout",
  "/proposal",
  "/manage-call",
  "/preview/template",
  "/preview/prospect",
  "/preview/my-website",
  "/design-lab",
  "/p/",
  "/w/",
  "/affiliate",
];

function RouteEnhancers() {
  const { pathname } = useLocation();
  const privateAppPrefixes = [
    "/businessos", "/admin", "/dashboard", "/login", "/signup", "/forgot-password",
    "/reset-password", "/checkout", "/affiliate",
  ];
  if (pathname.startsWith("/design-lab/preview/")) return null;
  const isCustomerDomain = isCustomerDomainHost();
  const isWebsiteRenderer = ["/w/", "/preview/template/", "/preview/prospect/", "/preview/my-website", "/p/"]
    .some((prefix) => pathname.startsWith(prefix));
  const isPrivateApp = privateAppPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const shouldEnhancePage = isCustomerDomain || isWebsiteRenderer || !isPrivateApp;
  const shouldCleanWebsiteCopy = isCustomerDomain || isWebsiteRenderer;

  if (!shouldEnhancePage) return null;
  return (
    <React.Suspense fallback={null}>
      <AgencyMotionDirector />
      <AgencyVisualDirector />
      {shouldCleanWebsiteCopy && <AgencyCopyDirector />}
    </React.Suspense>
  );
}

type SalesAnalyticsConsent = SalesTrackingConsent;

function readSalesAnalyticsConsent(): SalesAnalyticsConsent | null {
  return readSalesTrackingConsent();
}

function PublicAnalytics({ settings }: { settings: any }) {
  const { pathname, search } = useLocation();
  const [consent, setConsent] = React.useState<SalesAnalyticsConsent | null>(
    readSalesAnalyticsConsent,
  );

  React.useEffect(() => {
    setConsent(readSalesAnalyticsConsent());
  }, [pathname]);

  const privateRoute = /^\/case-studies\/showcase\/[^/]+\/preview(?:\/|$)/.test(pathname) || PRIVATE_ROUTE_PREFIXES.some(
    (prefix) =>
      pathname === prefix ||
      pathname.startsWith(prefix.endsWith("/") ? prefix : prefix + "/"),
  );
  const analyticsAllowed =
    settings?.salesCookieBannerEnabled === false ||
    (consent?.version === SALES_CONSENT_VERSION && consent.analytics === true);
  const marketingAllowed =
    settings?.salesCookieBannerEnabled === false ||
    (consent?.version === SALES_CONSENT_VERSION && consent.marketing === true);

  React.useEffect(() => {
    setPlatformTrackingContext({
      cookieBannerEnabled: settings?.salesCookieBannerEnabled !== false,
      consent,
    });
  }, [consent, settings?.salesCookieBannerEnabled]);

  React.useEffect(() => {
    notifyTrackingConsentChanged();
  }, [analyticsAllowed, marketingAllowed]);

  React.useEffect(() => {
    // The homepage has its own consent-aware Google tag.
    if (pathname === "/" || privateRoute || !analyticsAllowed) return;

    const measurementId = String(settings?.gaMeasurementId || "").trim();
    if (!/^G-[A-Z0-9]+$/.test(measurementId)) return;

    const analyticsWindow = window as any;
    analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
    if (typeof analyticsWindow.gtag !== "function") {
      analyticsWindow.gtag = function () {
        analyticsWindow.dataLayer.push(arguments);
      };
    }

    if (!document.querySelector('script[data-bt-ga="' + measurementId + '"]')) {
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
      script.setAttribute("data-bt-ga", measurementId);
      document.head.appendChild(script);
    }

    analyticsWindow.__btGa4Configured = analyticsWindow.__btGa4Configured || {};
    if (!analyticsWindow.__btGa4Configured[measurementId]) {
      analyticsWindow.gtag("js", new Date());
      analyticsWindow.gtag("config", measurementId, { send_page_view: false });
      analyticsWindow.__btGa4Configured[measurementId] = true;
    }

    const allowedParams = new URLSearchParams();
    const currentParams = new URLSearchParams(search);
    ["utm_source", "utm_medium", "utm_campaign", "utm_id", "utm_term", "utm_content"].forEach(
      (key) => {
        const value = currentParams.get(key);
        if (value) allowedParams.set(key, value);
      },
    );
    const query = allowedParams.toString();
    const pagePath = pathname + (query ? "?" + query : "");
    analyticsWindow.gtag("event", "page_view", {
      page_location: window.location.origin + pagePath,
      page_path: pagePath,
      page_title: document.title,
    });
  }, [
    analyticsAllowed,
    pathname,
    privateRoute,
    search,
    settings?.gaMeasurementId,
  ]);

  const saveConsent = (analytics: boolean, marketing: boolean) => {
    const next: SalesAnalyticsConsent = {
      necessary: true,
      functional: false,
      analytics,
      marketing,
      timestamp: new Date().toISOString(),
      version: SALES_CONSENT_VERSION,
    };
    try {
      localStorage.setItem(SALES_CONSENT_KEY, JSON.stringify(next));
    } catch {
      // Consent remains session-scoped when persistent storage is unavailable.
    }
    setPlatformTrackingContext({
      cookieBannerEnabled: settings?.salesCookieBannerEnabled !== false,
      consent: next,
    });
    notifyTrackingConsentChanged();
    setConsent(next);
  };

  const showCookieBanner =
    pathname !== "/" &&
    !privateRoute &&
    settings?.salesCookieBannerEnabled !== false &&
    !consent;

  if (!showCookieBanner) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed inset-x-4 bottom-4 z-[120] mx-auto max-w-4xl border border-white/10 bg-[#0c1224] p-5 text-white shadow-2xl"
    >
      <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <p className="text-sm font-semibold">Cookie preferences</p>
          <p className="mt-1 max-w-2xl text-xs font-medium leading-5 text-white/75">
            Necessary cookies keep the site working. Analytics and marketing cookies are optional and only load after consent.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => saveConsent(false, false)}
            className="border border-white/20 px-4 py-2 text-xs font-black"
          >
            Necessary only
          </button>
          <button
            onClick={() => saveConsent(true, true)}
            className="bg-white px-4 py-2 text-xs font-black text-[#10131c]"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}

const publicLoaders:Record<NonNullable<ReturnType<typeof publicRouteKind>>,()=>Promise<unknown>> = {
  "home":loadLandingPage,
  "profile":loadPersonalProfilePage,
  "sales":loadOwnSalesSeoPage,
  "comparison":loadComparisonGuidePage,
  "showcase-detail":loadStudioCaseStudyDetail,
  "showcase-preview":loadStudioShowcaseLivePreview,
  "blog":loadPublicBlogPostPage,
  "resource":loadPublicResourceArticlePage,
  "sample":loadWaasSamplePage,
  "book":loadBookDemo,
  marketing:loadPublicMarketingPages,
  portfolio:loadPublicMarketingPages,
  unified:loadUnifiedCommercial,
  "portfolio-demo":loadNativePortfolioDemo,
};
// Start the route and its motion dependency together on a direct public visit.
if (typeof window !== "undefined" && window.location.hostname === "app.bennietay.com") {
  const initialKind = publicRouteKind(window.location.pathname);
  if (initialKind && initialKind !== "home") {
    void publicLoaders[initialKind]().catch(() => {});
    if (initialKind === "marketing" || initialKind === "portfolio") void import("./lib/platformSiteCms").then(m => m.fetchPublishedPlatformCms()).catch(() => {});
    void loadRouteMotionProvider().catch(() => {});
  }
}
function PublicNavigationPrefetch(){
  const {pathname}=useLocation();
  React.useEffect(()=>{
    const kind=publicRouteKind(pathname);
    if(!kind)return;
    const prepare=(event:Event)=>{
      if(!(event.target instanceof Element))return;
      const link=event.target.closest("a[href]");
      if(!(link instanceof HTMLAnchorElement)||link.origin!==window.location.origin||link.target==="_blank"||link.hasAttribute("download"))return;
      const target=publicRouteKind(link.pathname);
      if(target){void publicLoaders[target]().catch(()=>{});if(target!=="home")void loadRouteMotionProvider().catch(()=>{});}
    };
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    const allowSpeculation=!connection?.saveData&&!/^(slow-2g|2g)$/.test(connection?.effectiveType||"");
    // One likely next route only, after first paint and only on suitable connections.
    let idleTimer:ReturnType<typeof setTimeout>|undefined;
    if(allowSpeculation){
      if(kind==="home")idleTimer=setTimeout(()=>{void loadPublicMarketingPages().catch(()=>{});void loadRouteMotionProvider().catch(()=>{});},1800);
      document.addEventListener("pointerover",prepare);
      document.addEventListener("focusin",prepare);
      document.addEventListener("touchstart",prepare,{passive:true});
    }
    return ()=>{
      if(idleTimer!==undefined)clearTimeout(idleTimer);
      document.removeEventListener("pointerover",prepare);
      document.removeEventListener("focusin",prepare);
      document.removeEventListener("touchstart",prepare);
    };
  },[pathname]);
  return null;
}
function PublicRouteTransition({children}:{children:React.ReactNode}){
  const {pathname}=useLocation();
  const isPublicRoute=Boolean(publicRouteKind(pathname));
  // React Router 7 schedules navigation in a transition. Keep the boundary
  // mounted at a stable position so already revealed public content stays
  // visible while a new lazy route suspends.
  return <div className={isPublicRoute?"bt-public-route-transition":undefined}>{children}</div>;
}
// The static first-paint shell remains available until the actual route commits.
function RouteReady(){
  const {pathname}=useLocation();
  React.useLayoutEffect(()=>{
    document.getElementById("bt-public-start")?.remove();
    // Static crawler summaries are useful without JS, but must not leave a
    // second native H1 in the mounted application DOM.
    document.getElementById("server-page-summary")?.remove();
    document.documentElement.removeAttribute("data-bt-public-start");
  },[pathname]);
  return null;
}
function PublicRouteFallback(){
  const {pathname}=useLocation();
  if(document.documentElement.hasAttribute("data-bt-public-start")) return null;
  // Never show the generic preparing-page skeleton on the homepage.
  if(publicRouteKind(pathname)==="home") return null;
  if(!publicRouteKind(pathname)) return <LoadingFallback/>;
  return <div className="bt-public-route-skeleton" aria-label="Preparing page" role="status">
    <div className="bt-public-route-skeleton-nav"><a href="/">Bennie Studio</a><a href="/pricing">Pricing</a><a href="/generate-preview">Free website preview</a></div>
    <div className="bt-public-route-skeleton-body" aria-hidden="true"><span/><span/><span/><span/></div>
  </div>;
}
function RouteRobotsMeta() {
  const { pathname } = useLocation();
  const privateRoute =
    /^\/(admin|businessos|dashboard|checkout|preview-order|login|signup|forgot-password|reset-password|profile)(\/|$)/.test(pathname) ||
    /^\/(manage-call|proposal|preview\/(?:template|prospect|my-website)|w|p|review)(\/|$)/.test(pathname) ||
    /^\/affiliate\/(login|signup)(\/|$)/.test(pathname);
  const illustrativePreview = /^\/case-studies\/showcase\/[^/]+\/preview(?:\/|$)/.test(pathname) || /^\/portfolio\/demo(?:\/|$)/.test(pathname);
  const host = window.location.hostname.toLowerCase();
  const isVercelPreview = host.endsWith(".vercel.app");
  const robots = privateRoute
    ? "noindex,nofollow"
    : (illustrativePreview || isVercelPreview)
      ? "noindex,follow"
      : "index,follow";
  // The managed Helmet adapter handles robots without emitting any title.
  // Keep one owner so CMS noindex cannot be overwritten by a separate effect.
  return <Helmet><meta name="robots" content={robots} /></Helmet>;
}

function isCustomerDomainHost() {
  const host = window.location.hostname.toLowerCase();
  const tenant = classifyTenantHost(host, {
    PLATFORM_HOSTS: import.meta.env.VITE_PLATFORM_HOSTS,
    WAAS_ROOT_DOMAIN: import.meta.env.VITE_WAAS_ROOT_DOMAIN,
    WAAS_ROOT_DOMAINS: import.meta.env.VITE_WAAS_ROOT_DOMAINS,
  });
  return Boolean(host) && tenant.kind !== "platform" && !host.endsWith(".local");
}

function CustomDomainWebsiteRoute() {
  const [businessId, setBusinessId] = React.useState<string | null>(null);
  const [websiteId, setWebsiteId] = React.useState<string | null>(null);
  const [initialWebsite, setInitialWebsite] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    let cancelled = false;

    const resolveDomain = async () => {
      try {
        const response = await fetch(
          `/api/custom-domain/resolve?host=${encodeURIComponent(window.location.hostname)}&content=1`,
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Domain is not connected.");
        if (!payload.businessId || !payload.websiteId || !payload.website) throw new Error("Domain has no assigned published website.");
        if (payload.website.id !== payload.websiteId || payload.website.business_id !== payload.businessId) throw new Error("Domain website scope did not match.");
        const { normalizeWebsiteForPreview } = await import("./lib/websiteButtons");
        if (cancelled) return;
        const mappedWebsite = normalizeWebsiteForPreview({
          id: payload.website.id,
          businessId: payload.businessId,
          theme: payload.website.theme,
          pages: payload.website.pages,
          seo: payload.website.seo,
          status: payload.website.status,
          updatedAt: new Date(payload.website.updated_at).getTime(),
        } as any);
        if (!cancelled) {
          setBusinessId(payload.businessId);
          setWebsiteId(payload.websiteId);
          setInitialWebsite(mappedWebsite);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || "Domain is not connected.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    resolveDomain();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingFallback message="Loading website..." />;

  if (error || !businessId || !websiteId) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 text-center shadow-2xl">
          <Globe className="h-10 w-10 mx-auto mb-4 text-indigo-300" />
          <h1 className="text-2xl font-black mb-3">Domain Not Connected</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            This domain is pointing to Bennie Studio, but it is not connected to
            a published customer website yet.
          </p>
          <p className="mt-4 text-xs text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  return <WebsiteRenderer key={websiteId} initialData={initialWebsite} businessIdOverride={businessId} websiteIdOverride={websiteId} />;
}

function RouteMotionBoundary({children,always=false}:{children:React.ReactNode;always?:boolean}){
  const {pathname}=useLocation();
  if(!always&&(pathname==="/"||pathname===""))return <>{children}</>;
  return <RouteMotionProvider>{children}</RouteMotionProvider>;
}

export default function App() {
  const { profile } = useAuth();
  const [platformSettings, setPlatformSettings] = React.useState<any>(() => {
    try {
      const cached = sessionStorage.getItem("bts_platform_settings");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [, setLoadingSettings] = React.useState(() => {
    try {
      return !sessionStorage.getItem("bts_platform_settings");
    } catch {
      return true;
    }
  });
  const defaultSiteTitle =
    typeof platformSettings?.salesPageTitle === "string" &&
    platformSettings.salesPageTitle.trim()
      ? platformSettings.salesPageTitle.trim()
      : "Bennie Studio";

  React.useEffect(() => {
    let cancelled = false;
    const fetchSettings = async () => {
      try {
        const data = await getPublicSiteConfig();
        if (data?.platform) {
          if (!cancelled) setPlatformSettings(data.platform);
          try {
            sessionStorage.setItem("bts_platform_settings", JSON.stringify(data.platform));
          } catch {
            // Settings cache is an optimization only.
          }
        }
      } catch (err) {
        console.error("Error fetching platform settings:", err);
      } finally {
        if (!cancelled) setLoadingSettings(false);
      }
    };

    fetchSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  if (isCustomerDomainHost()) {
    return (
      <HelmetProvider>
        <ErrorBoundary>
          <Router>
            <ScrollToTop />
            <RouteEnhancers />
            <Suspense fallback={<LoadingFallback />}>
              <RouteMotionBoundary always>
                <Routes><Route path="*" element={<CustomDomainWebsiteRoute />} /></Routes>
              </RouteMotionBoundary>
            </Suspense>
          </Router>
        </ErrorBoundary>
      </HelmetProvider>
    );
  }

  // If maintenance mode is on and user is NOT a super admin, show coming soon page
  if (platformSettings?.maintenanceMode && profile?.role !== "super_admin") {
    return (
      <HelmetProvider>
        <Router>
          <ScrollToTop />
          <RouteRobotsMeta />
          <TrafficTracker settings={platformSettings} />
            <PublicAnalytics settings={platformSettings} />
          <Suspense fallback={<LoadingFallback />}>
            <RouteMotionBoundary always>
            <RouteReady />
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="*"
                element={<ComingSoonPage settings={platformSettings} />}
              />
            </Routes>
            </RouteMotionBoundary>
          </Suspense>
        </Router>
      </HelmetProvider>
    );
  }

  return (
    <HelmetProvider>
      <ErrorBoundary>
        <Router>
          <ScrollToTop />
          <RouteRobotsMeta />
          <TrafficTracker settings={platformSettings} />
            <PublicAnalytics settings={platformSettings} />
          <RouteEnhancers />
          <Helmet defaultTitle={defaultSiteTitle}>
            <meta
              name="keywords"
              content="lead generation website, managed website plans, small business website design, WhatsApp enquiry website, local SEO website, clinic website design, renovation contractor website, beauty salon website, consultant website, Bennie Studio"
            />
            {/* Platform SEO */}
            <meta
              property="og:title"
              content={defaultSiteTitle}
            />
            <meta
              property="og:description"
              content="Premium managed website growth for service businesses: clearer offers, stronger CTAs, lead capture, local SEO foundations and continuous improvement."
            />
            <meta property="og:type" content="website" />
            <meta name="twitter:card" content="summary_large_image" />
            <script type="application/ld+json">
              {`
              {
                "@context": "https://schema.org",
                "@type": "Organization",
                "name": "Bennie Studio",
                "url": "https://app.bennietay.com/",
                "description": "Premium managed website growth systems for service businesses.",
                "sameAs": []
              }
            `}
            </script>
          </Helmet>
          <Suspense fallback={null}><Toaster position="top-right" /></Suspense>
          <PublicNavigationPrefetch />
          <Suspense fallback={<PublicRouteFallback />}>
            <PublicRouteTransition>
              <RouteMotionBoundary>
              <RouteReady />
              <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/personal-profile" element={<PersonalProfilePage />} />
              <Route path="/pay-monthly-websites" element={<OwnSalesSeoPage />} />
              <Route path="/pay-monthly-websites/:market" element={<Navigate to="/pay-monthly-websites" replace />} />
              <Route path="/website-design/*" element={<Navigate to="/website-subscription-service" replace />} />
              <Route path="/website-subscription-service" element={<OwnSalesSeoPage />} />
              <Route path="/website-subscription-service/:market" element={<Navigate to="/website-subscription-service" replace />} />
              <Route path="/managed-website-vs-diy" element={<ComparisonGuidePage kind="diy" />} />
              <Route path="/managed-website-vs-agency" element={<ComparisonGuidePage kind="agency" />} />
              <Route path="/portfolio" element={<UnifiedPortfolio />} />
              <Route path="/portfolio/client-work" element={<Navigate to="/portfolio" replace />} />
              <Route path="/portfolio/studies/:slug" element={<UnifiedPortfolioStudy />} />
              <Route path="/portfolio/project/:id" element={<UnifiedPortfolioProject />} />
              <Route path="/portfolio/demo/:slug/:view?" element={<NativePortfolioDemo />} />
              <Route path="/custom-websites" element={<CustomWebsiteServices />} />
              <Route path="/ecommerce" element={<EcommerceServices />} />
              <Route path="/agency-partners" element={<AgencyPartners />} />
              <Route path="/services" element={<PublicMarketingPages />} />
              <Route path="/about" element={<PublicMarketingPages />} />
              <Route path="/resources" element={<PublicMarketingPages />} />
              <Route path="/resources/:slug" element={<PublicResourceArticlePage />} />
              <Route path="/contact" element={<PublicMarketingPages />} />
              <Route path="/templates" element={<PublicMarketingPages />} />
              <Route path="/pricing" element={<PublicMarketingPages />} />
              <Route path="/how-it-works" element={<PublicMarketingPages />} />
              <Route path="/case-studies" element={<Navigate to="/examples" replace />} />
              <Route path="/design-lab" element={<DesignLab />} />
              <Route path="/design-lab/preview/:briefId/:concept" element={<DesignStudyPreview />} />
              <Route path="/case-studies/showcase/:slug" element={<StudioCaseStudyDetail />} />
              <Route path="/case-studies/showcase/:slug/preview" element={<StudioShowcaseLivePreview />} />
              <Route path="/case-studies/showcase/:slug/preview/:page" element={<StudioShowcaseLivePreview />} />
              <Route path="/dental-clinics" element={<PublicMarketingPages />} />
              <Route path="/examples" element={<PublicPortfolioPage />} />
              <Route path="/website-audit" element={<PublicMarketingPages />} />
              <Route path="/review/:code" element={<PublicMarketingPages />} />
              <Route path="/generate-preview" element={<PublicMarketingPages />} />
              <Route path="/preview-order" element={<PublicMarketingPages />} />
              <Route path="/blog/:slug" element={<PublicBlogPostPage />} />
              <Route path="/clinic-website-design" element={<PublicMarketingPages />} />
              <Route path="/clinic-website-design-malaysia" element={<Navigate to="/clinic-website-design" replace />} />
              <Route path="/renovation-contractor-website-design" element={<PublicMarketingPages />} />
              <Route path="/beauty-salon-website-design" element={<PublicMarketingPages />} />
              <Route path="/tuition-centre-website-design" element={<PublicMarketingPages />} />
              <Route path="/consultant-website-design" element={<PublicMarketingPages />} />
              <Route path="/professional-services-website-design" element={<PublicMarketingPages />} />
              <Route path="/accounting-firm-website-design" element={<PublicMarketingPages />} />
              <Route path="/local-service-website-design" element={<PublicMarketingPages />} />
              <Route path="/portfolio/sample/:sampleType" element={<WaasSamplePage />} />
              <Route path="/demo" element={<DemoModePage />} />
              <Route path="/book-demo" element={<BookDemo />} />
              <Route path="/apply-custom" element={<Navigate to="/book-demo" replace />} />
              <Route path="/manage-call/:token" element={<ManageCallBooking />} />
              <Route path="/proposal/:token" element={<PublicProposalPage />} />
              <Route path="/preview/my-website" element={<AccountWebsitePreview />} />
              <Route path="/preview/prospect/:previewId" element={<ProspectPreviewPage />} />
              <Route path="/p/:previewId" element={<ProspectPreviewPage />} />
              <Route path="/privacy" element={<PolicyPage type="privacy" />} />
              <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
              <Route path="/terms" element={<PolicyPage type="terms" />} />
              <Route path="/terms-of-service" element={<PolicyPage type="terms" />} />
              <Route path="/cookie-policy" element={<PolicyPage type="cookie" />} />
              <Route path="/data-processing-agreement" element={<PolicyPage type="dpa" />} />
              <Route path="/subprocessors" element={<PolicyPage type="subprocessors" />} />
              <Route path="/acceptable-use-policy" element={<PolicyPage type="acceptable-use" />} />
              <Route path="/w/:businessId" element={<WebsiteRenderer />} />
              <Route path="/f/:businessId/:funnelSlug/:stepSlug?" element={<PublicFunnelPage />} />
              <Route path="/preview/template/:templateId" element={<WebsiteRenderer isTemplatePreview={true} />} />
              <Route
                path="/affiliate/join/:businessId"
                element={<AffiliateJoinPage />}
              />
              <Route path="/affiliate/join" element={<AffiliateJoinPage />} />

              {/* Business Admin Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/signup"
                element={<LoginPage initialSignUp={true} />}
              />
              <Route path="/affiliate/login" element={<AffiliateAuthPage />} />
              <Route path="/affiliate/signup" element={<AffiliateAuthPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/checkout/success" element={<CheckoutStatusPage status="success" />} />
              <Route path="/checkout/cancel" element={<CheckoutStatusPage status="cancel" />} />

              {/* Top-level Profile Redirect */}
              <Route
                path="/profile"
                element={<Navigate to="/dashboard/profile" replace />}
              />

              <Route path="/dashboard/*" element={<CustomerDashboardRoute />} />
              <Route path="/admin/*" element={<AdminDashboardRoute />} />
              <Route path="/businessos/*" element={<BusinessOSRoute />} />

              <Route path="*" element={<PublicNotFoundPage />} />
              </Routes>
              </RouteMotionBoundary>
            </PublicRouteTransition>
          </Suspense>
        </Router>
      </ErrorBoundary>
    </HelmetProvider>
  );
}
