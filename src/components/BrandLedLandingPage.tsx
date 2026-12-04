import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { HOME_SEO_TITLE, preferShortStudioTitle } from "../lib/publicSeoTitles";
import {
  ArrowRight,
  Check,
} from "lucide-react";
import { PublicSiteFooter, PublicSiteHeader } from "./PublicSiteChrome";
import { trackAffiliateClick, trackPublicEvent } from "../lib/publicTracking";
import {
  COMMERCIAL_FALLBACK_PRODUCTS,
  formatCommercialMoney,
  getCommercialPrice,
  getStoredMarket,
  formatCommitmentLabel,
  getMinimumTermMonths,
} from "../lib/commercialPricing";
import { usePublicCommercialPricing } from "../hooks/usePublicCommercialPricing";
import { ConversionHomepage } from "./ConversionHomepage";
import "../styles/homepageEditorialPolish.css";
import "../styles/homepageSecondPass.css";
import { usePublishedPlatformCms } from "../lib/platformSiteCms";
import { PlatformCmsSections } from "./PlatformCmsSections";
import { getPublicSiteConfig } from "../lib/publicSiteConfigCache";
import {
  notifyTrackingConsentChanged,
  readSalesTrackingConsent,
  SALES_CONSENT_KEY,
  SALES_CONSENT_VERSION,
  type SalesTrackingConsent,
  setPlatformTrackingContext,
} from "../lib/trackingConsent";

type Consent = SalesTrackingConsent;

const faqs = [
  ["What do I pay to get started?", "The first payment is setup plus the first month of service. The pricing step shows your selected plan, market currency, due-today amount and billing terms before checkout."],
  ["What happens after launch?", "Your plan continues to cover managed hosting, maintenance and its stated update allowance. Higher tiers include additional conversion, local SEO and growth work."],
  ["Who approves the website before it goes live?", "Bennie Studio reviews the build, then you review and approve it before publication. Your plan covers hosting, maintenance and the stated update allowance after launch."],
  ["What if I cancel or move my website?", "Your domain and supplied business assets remain yours. Review the plan's initial term, cancellation notice and handover options in the written terms before checkout."],
  ["Can I see a direction before buying?", "Yes. The free preview is an illustrative starting direction, not the finished paid website. No card is required."],
];



export default function BrandLedLandingPage() {
  const navigate = useNavigate();
  const siteCms = usePublishedPlatformCms();
  const pageCms = siteCms.pages["/"];
  const [market] = React.useState(getStoredMarket);
  const { products, loading: pricingLoading, error: pricingError } = usePublicCommercialPricing(market);
  const [platformSettings, setPlatformSettings] = React.useState<any>(null);
  const [verifiedProof, setVerifiedProof] = React.useState<any[]>([]);
  const [manageCookies, setManageCookies] = React.useState(false);
  const [consent, setConsent] = React.useState<Consent | null>(() => readSalesTrackingConsent());

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const referralCode = params.get("ref") || params.get("referral") || "";
    if (referralCode) trackAffiliateClick(referralCode);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const approvedIds = Array.isArray(platformSettings?.publicProofTestimonialIds)
      ? platformSettings.publicProofTestimonialIds.filter(Boolean)
      : [];
    if (!approvedIds.length) {
      setVerifiedProof([]);
      return () => { cancelled = true; };
    }
    void import("../lib/supabase").then(({supabase}) => supabase
      .from("customer_testimonials")
      .select("id,title,customer_name,company,testimonial,result_summary,result_metrics,date_approved")
      .in("id", approvedIds)
      .eq("publish_status", "published")
      .eq("consent_status", "approved")
      .order("date_approved", { ascending: false })
      .limit(3)
      .then(({ data }) => { if (!cancelled) setVerifiedProof(data || []); }))
      .catch(() => { if (!cancelled) setVerifiedProof([]); });
    return () => { cancelled = true; };
  }, [platformSettings?.publicProofTestimonialIds]);

  React.useEffect(() => {
    let cancelled = false;
    getPublicSiteConfig()
      .then((payload) => { if (!cancelled) setPlatformSettings(payload?.platform || null); })
      .catch(() => null);
    return () => { cancelled = true; };
  }, []);

  const saveConsent = (analytics: boolean, marketing: boolean) => {
    const next: Consent = {
      necessary: true,
      functional: false,
      analytics,
      marketing,
      timestamp: new Date().toISOString(),
      version: SALES_CONSENT_VERSION,
    };
    setConsent(next);
    setManageCookies(false);
    try { localStorage.setItem(SALES_CONSENT_KEY, JSON.stringify(next)); } catch {}
    setPlatformTrackingContext({
      cookieBannerEnabled: platformSettings?.salesCookieBannerEnabled !== false,
      consent: next,
    });
    notifyTrackingConsentChanged();
  };

  const managed = products.find((product) => product.slug === "managed-website") || COMMERCIAL_FALLBACK_PRODUCTS[0];
  const growth = products.find((product) => product.slug === "website-growth") || COMMERCIAL_FALLBACK_PRODUCTS[1];
  const partner = products.find((product) => product.slug === "growth-partner") || COMMERCIAL_FALLBACK_PRODUCTS[2];
  const priced = [managed, growth, partner].map((product) => ({
    product,
    price: getCommercialPrice(product, market),
  }));
  const planBestFor = ["A clear business presence", "Conversion and local SEO", "Expanded growth support"];
  // Three differentiators per plan, rather than repeating the same comparison
  // labels and terms in every card. Full contractual scope stays on /pricing.
  const planHighlights = [
    ["Up to 5 core pages", "Clear enquiry paths", "Routine managed updates"],
    ["Conversion improvements", "Local SEO expansion", "Monthly growth support"],
    ["Expanded page options", "Performance reporting", "Consultant-led guidance"],
  ] as const;

  const go = (path: string, label: string) => {
    trackPublicEvent({ eventType: "sales_cta_clicked", label, target: path });
    if (path.startsWith("/generate-preview")) trackPublicEvent({eventType:"preview_cta_clicked",label,target:path});
    navigate(path);
  };

  const analyticsAllowed = platformSettings?.salesCookieBannerEnabled === false || Boolean(consent?.analytics);
  const marketingAllowed = platformSettings?.salesCookieBannerEnabled === false || Boolean(consent?.marketing);
  const showCookieBanner = platformSettings?.salesCookieBannerEnabled !== false && (!consent || manageCookies);

  React.useEffect(() => {
    notifyTrackingConsentChanged();
  }, [analyticsAllowed, marketingAllowed]);

  return (
    <div className={"brand-public min-h-screen overflow-x-hidden bg-[#f6f7fb] text-[#10131c]" + (showCookieBanner ? " c27-cookie-present" : "")}>
      <Helmet>
        <title>{HOME_SEO_TITLE}</title>
        <meta name="description" content={"Managed websites for renovation contractors. Showcase your projects, make quote requests easy and get ongoing website care. See a free website preview."} />
        {pageCms?.noIndex && <meta name="robots" content="noindex,nofollow" />}
        <link rel="canonical" href={pageCms?.canonicalUrl || "https://app.bennietay.com/"} />
        <meta property="og:title" content={HOME_SEO_TITLE} />
        <meta property="og:description" content={"Managed websites for renovation contractors. Showcase your projects, make quote requests easy and get ongoing website care. See a free website preview."} />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={pageCms?.ogImage || "https://app.bennietay.com/og-preview.svg"} />
        <meta name="twitter:card" content="summary_large_image" />
        {analyticsAllowed && platformSettings?.gaMeasurementId ? <script async src={`https://www.googletagmanager.com/gtag/js?id=${platformSettings.gaMeasurementId}`} /> : null}
        {analyticsAllowed && platformSettings?.gaMeasurementId ? (
          <script>{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${platformSettings.gaMeasurementId}');
          `}</script>
        ) : null}
        {marketingAllowed && platformSettings?.metaPixelId ? (
          <script>{`
            !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
            n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
            (window, document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${platformSettings.metaPixelId}');fbq('track', 'PageView');
          `}</script>
        ) : null}
      </Helmet>

      <PublicSiteHeader />

      <main>
        <ConversionHomepage onCta={go} />


        {verifiedProof.length ? (
          <section className="border-y border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="brand-shell brand-section">
              <div className="grid gap-10 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <p className="brand-kicker !text-[#1D4ED8]">Verified customer proof</p>
                  <h2 className="mt-4 !text-[#0F172A]">Approved testimonials</h2>
                </div>
                <div className="grid gap-4 lg:col-span-8">
                  {verifiedProof.map((proof) => (
                    <article key={proof.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-7">
                      <p className="text-lg leading-8 !text-[#0F172A]">“{proof.testimonial}”</p>
                      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-[#E2E8F0] pt-5">
                        <div><p className="font-semibold !text-[#0F172A]">{proof.customer_name || "Customer"}</p><p className="mt-1 text-sm !text-[#475569]">{proof.company || proof.title || proof.result_summary}</p></div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section id="plans" className="c26-pricing-section scroll-mt-24 border-y border-[#dfe2ea] bg-white">
          <div className="brand-shell brand-section c26-pricing-shell">
            <div className="c27-pricing-header">
              <div>
                <p className="brand-kicker">Simple, transparent pricing</p>
                <h2 className="mt-4">Choose the right level of website care.</h2>
              </div>
              <p className="max-w-lg text-sm leading-6 text-[#526071]">One setup fee plus a monthly plan. Compare full scope on the pricing page.</p>
            </div>
            {pricingError && <p role="status" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">Live USD prices are temporarily unavailable. Explore the plan differences and request confirmed pricing before payment.</p>}
            <div className="c26-pricing-featured c27-pricing-featured mt-7 grid gap-5 md:grid-cols-3">
                  {priced.map(({ product, price }, index) => {
                    const isRecommended = product.slug === "website-growth";
                    const priceReady = !pricingLoading && !pricingError && Boolean(price);
                    return (
                      <article key={product.slug} className={isRecommended ? "c27-plan-card c27-plan-card-featured flex h-full flex-col rounded-2xl border border-[#0F172A] bg-[#0F172A] p-7 text-white shadow-sm" : "c27-plan-card flex h-full flex-col rounded-2xl border border-[#E2E8F0] bg-white p-7 shadow-sm"}>
                        <div>
                          <p className={isRecommended ? "text-xs font-semibold uppercase tracking-[0.08em] !text-[#b9b1ff]" : "text-xs font-semibold uppercase tracking-[0.08em] text-[#5746e8]"}>{isRecommended ? "Recommended" : planBestFor[index]}</p>
                          <h3 className={isRecommended ? "mt-2 !text-white" : "mt-2"}>{product.name}</h3>
                        </div>
                        <p className={isRecommended ? (priceReady ? "mt-7 text-3xl font-semibold !text-white" : "mt-7 text-lg font-semibold !text-white") : (priceReady ? "mt-7 text-3xl font-semibold" : "mt-7 text-lg font-semibold")}>{priceReady ? formatCommercialMoney(price?.monthlyPrice, price?.currency || "USD") : pricingLoading ? "Checking rates…" : "Price unavailable"}{priceReady && <span className={isRecommended ? "text-sm font-normal !text-white/75" : "text-sm font-normal text-[#5f6673]"}>/month</span>}</p>
                        <p className={isRecommended ? "mt-1 text-sm !text-white/75" : "mt-1 text-sm text-[#5f6673]"}>{priceReady ? `+ ${formatCommercialMoney(price?.setupFee, price?.currency || "USD")} one-time setup` : "Setup price needs confirmation"}</p>
                        <p className={isRecommended ? "mt-2 text-sm font-semibold !text-white" : "mt-2 text-sm font-semibold text-[#141821]"}>First payment: {!priceReady || price?.monthlyPrice == null ? "Not available" : formatCommercialMoney((price.setupFee || 0) + price.monthlyPrice, price.currency)}</p>
                        <p className={isRecommended ? "mt-2 text-sm !text-white/85" : "mt-2 text-sm text-slate-600"}>{priceReady ? formatCommitmentLabel(getMinimumTermMonths(price)) : "Term needs confirmation"}</p>
                        <div className={isRecommended ? "mt-5 flex-1 border-t border-white/25 pt-5" : "mt-5 flex-1 border-t border-[#E2E8F0] pt-5"}>
                          <ul className="space-y-3">
                            {planHighlights[index].map((highlight) => (
                              <li key={highlight} className={isRecommended ? "flex items-start gap-2.5 text-sm leading-5 !text-white/85" : "flex items-start gap-2.5 text-sm leading-5 text-[#526071]"}>
                                <Check className={isRecommended ? "mt-0.5 h-4 w-4 shrink-0 text-[#b9b1ff]" : "mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]"} aria-hidden="true" />
                                {highlight}
                              </li>
                            ))}
                          </ul>
                        </div>

                      </article>
                    );
                  })}
            </div>
             <p className="mt-5 text-center text-sm leading-6 text-[#475569]">
              Prices in USD, before tax. No leads, rankings or sales are guaranteed.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-semibold">
              <Link to="/pricing" className="text-[#1D4ED8] underline underline-offset-4 hover:text-[#1741ed]">Compare full plan scope</Link>
              <Link to="/generate-preview" onClick={() => trackPublicEvent({ eventType: "sales_cta_clicked", label: "Pricing section free preview", target: "/generate-preview" })} className="text-[#1D4ED8] underline underline-offset-4 hover:text-[#1741ed]">Get a free website direction</Link>
            </div>
          </div>
        </section>


        <section className="brand-shell py-12"><h2 className="text-2xl font-semibold">How it works</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">{[["1. Share your business","Tell us about your renovation services."],["2. Review your free preview","Choose your plan and confirm the scope."],["3. Approve and launch","We build, host and maintain the agreed website."]].map(([title,copy])=><div key={title} className="rounded-lg border border-slate-200 bg-white p-5"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm text-slate-600">{copy}</p></div>)}</div></section>
        <section className="brand-shell py-12"><div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"><h2 className="text-2xl font-semibold">What you keep</h2><ul className="mt-4 space-y-2 text-slate-700"><li>Your domain</li><li>Your supplied content, logos and images, subject to third-party rights</li><li>A portable static website export available in your account before your service ends</li></ul><p className="mt-4 text-sm text-slate-600">Platform code and proprietary tools are not included. Dynamic features must be reconnected when moving. <Link to="/terms" className="underline">Read the terms</Link>.</p></div></section>
        <section className="brand-shell py-6"><p className="text-sm text-slate-600">Not in renovation? <Link to="/services" className="underline">See websites for other industries.</Link></p></section>

        <section className="c26-close"><div className="brand-shell"><div><h2>See your renovation website before you commit.</h2></div><div><button type="button" onClick={()=>go("/generate-preview?industry=contractor","Homepage closing preview")}>See my free website preview <ArrowRight size={18}/></button></div></div></section>
      </main>

      <PublicSiteFooter
        tagline="A managed website system for service businesses that need stronger trust, clearer enquiries and ongoing improvement."
        email={platformSettings?.supportEmail}
        onManageCookies={() => setManageCookies(true)}
      />

      {showCookieBanner ? (
        <div className="c27-cookie-notice fixed inset-x-4 bottom-4 z-[120] mx-auto max-w-4xl border border-white/10 bg-[#0c1224] p-5 text-white shadow-2xl">
          <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-sm font-semibold">Cookie preferences</p>
              <p className="mt-1 max-w-2xl text-sm font-medium leading-6 text-white/85">Necessary cookies keep the site working. Analytics and marketing cookies are optional and only load after consent.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => saveConsent(false, false)} className="border border-white/40 px-4 py-2 text-sm font-bold">Necessary only</button>
              <button onClick={() => saveConsent(true, true)} className="bg-white px-4 py-2 text-sm font-bold text-[#10131c]">Accept all</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
