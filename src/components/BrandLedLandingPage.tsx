import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { HOME_SEO_TITLE } from "../lib/publicSeoTitles";
import {
  ArrowRight,
  Check,
} from "lucide-react";
import { ServicePathChooser } from "./ServicePathChooser";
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
  ["What do I pay to get started?", "Setup plus your first month. All fees and terms are shown before checkout."],
  ["What happens after launch?", "Hosting, maintenance and updates continue within your plan."],
  ["Who approves the website before it goes live?", "You review and approve the website before it goes live."],
  ["What if I cancel or move my website?", "Export your website before service ends. See the ownership section and written cancellation terms."],
  ["Can I see a direction before buying?", "Yes. Review a free preliminary preview before buying. No card required."],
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
      .select("id,title,customer_name,company,testimonial,date_approved")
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
  const priced = [managed, growth].map((product) => ({
    product,
    price: getCommercialPrice(product, market),
  }));
  const profilePlan = products.find(product => product.slug === "personal-profile") || COMMERCIAL_FALLBACK_PRODUCTS.find(product => product.slug === "personal-profile")!;
  const secondaryPlans = [profilePlan, partner].map(product => ({product, price: getCommercialPrice(product, market)}));
  const planBestFor = ["A clear business presence", "Conversion and local SEO"];
  // Three differentiators per plan, rather than repeating the same comparison
  // labels and terms in every card. Full contractual scope stays on /pricing.
  const planHighlights = [
    ["Up to 5 core pages", "Clear enquiry paths", "Routine managed updates"],
    ["Conversion improvements", "Local SEO expansion", "Monthly growth support"],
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
        <meta name="description" content={"Build trust and make customer enquiries easier with a professional managed business website. Design, hosting and ongoing care. Start with a free preview."} />
        {pageCms?.noIndex && <meta name="robots" content="noindex,nofollow" />}
        <link rel="canonical" href={pageCms?.canonicalUrl || "https://app.bennietay.com/"} />
        <meta property="og:title" content={HOME_SEO_TITLE} />
        <meta property="og:description" content={"Build trust and make customer enquiries easier with a professional managed business website. Design, hosting and ongoing care. Start with a free preview."} />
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
        <ConversionHomepage onCta={go} managedPrice={!pricingLoading && !pricingError && priced[0].price?.monthlyPrice != null ? `${formatCommercialMoney(priced[0].price.setupFee, priced[0].price.currency)} setup + ${formatCommercialMoney(priced[0].price.monthlyPrice, priced[0].price.currency)}/month` : undefined} />
        <ServicePathChooser current="services" />


        {verifiedProof.length ? (
          <section className="border-y border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="brand-shell brand-section">
              <div className="grid gap-10 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <p className="brand-kicker !text-[#1D4ED8]">Verified customer proof</p>
                  <h2 className="mt-4 !text-[#0F172A]">What our customers say</h2>
                </div>
                <div className="grid gap-4 lg:col-span-8">
                  {verifiedProof.map((proof) => (
                    <article key={proof.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-7">
                      <p className="text-lg leading-8 !text-[#0F172A]">“{proof.testimonial}”</p>
                      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-[#E2E8F0] pt-5">
                        <div><p className="font-semibold !text-[#0F172A]">{proof.customer_name || "Customer"}</p><p className="mt-1 text-sm !text-[#475569]">{proof.company || proof.title}</p></div>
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
              <p className="max-w-lg text-sm leading-6 text-[#526071]">One setup fee plus a monthly plan. Choose the support you need.</p>
            </div>
            {pricingError && <p role="status" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">Live USD prices are temporarily unavailable. Explore the plan differences and <Link className="font-bold underline" to="/book-demo">request a confirmed quotation</Link> before payment.</p>}
            <div className="c26-pricing-featured c27-pricing-featured mt-7 grid gap-5 md:grid-cols-2">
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
                        <button onClick={() => go(isRecommended ? "/generate-preview" : "/pricing#plan-" + product.slug, isRecommended ? "Recommended plan free preview" : "Explore " + product.name)} className={isRecommended ? "c27-plan-cta c27-plan-cta-featured mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1D4ED8] px-5 font-semibold text-white hover:bg-[#2563EB]" : "c27-plan-cta mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1D4ED8] px-5 font-semibold text-white hover:bg-[#2563EB]"}>
                           {isRecommended ? "See my free website preview" : "View Managed Website plan"} <ArrowRight className="ml-2 h-4 w-4" />
                         </button>
                         {isRecommended ? <Link to={"/pricing#plan-" + product.slug} className="c27-plan-more">Review {product.name} plan details</Link> : null}
                      </article>
                    );
                  })}
            </div>
            <div className="c26-pricing-alternatives c27-pricing-alternatives mt-6">
               <div className="c27-alternative-heading"><strong>Other ways to work with us</strong><span>For different business needs.</span></div>
               <div className="c27-alternative-grid">
                 {secondaryPlans.map(({ product, price }) => (
                   <Link key={product.slug} to={product.slug === "personal-profile" ? "/personal-profile" : "/pricing#plan-growth-partner"} className="c27-alternative-option">
                     <span>{product.name}</span>
                     <strong>{!pricingLoading && !pricingError && price ? formatCommercialMoney(price.monthlyPrice, price.currency || "USD") : "See current rate"}{!pricingLoading && !pricingError && price ? <small> /month</small> : null}</strong>
                     <span>{!pricingLoading && !pricingError && price ? `+ ${formatCommercialMoney(price.setupFee, price.currency)} one-time setup · ${formatCommitmentLabel(getMinimumTermMonths(price))}` : "Setup and term need confirmation"}</span>
                     <span>{product.slug === "personal-profile" ? "For individuals and professional identities" : "For businesses needing deeper ongoing support"}</span>
                     <span className="c27-alternative-action">See details <ArrowRight size={16} aria-hidden="true"/></span>
                   </Link>
                 ))}
               </div>
             </div>
             <p className="mt-5 text-center text-sm leading-6 text-[#475569]">
              No leads, rankings or sales are guaranteed. Prices in USD, before tax.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-semibold">
              <Link to="/pricing" className="text-[#1D4ED8] underline underline-offset-4 hover:text-[#1741ed]">Compare full plan scope</Link>
              <Link to="/generate-preview" onClick={() => trackPublicEvent({ eventType: "sales_cta_clicked", label: "Pricing section free preview", target: "/generate-preview" })} className="text-[#1D4ED8] underline underline-offset-4 hover:text-[#1741ed]">See my free website preview</Link>
            </div>
          </div>
        </section>


        <section className="brand-shell py-12" aria-labelledby="website-ownership"><div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"><h2 id="website-ownership" className="text-2xl font-semibold">What you keep</h2><div className="mt-5 grid gap-4 sm:grid-cols-3"><div><h3 className="font-semibold">Your domain</h3><p className="mt-1 text-sm text-slate-600">You keep control of your domain.</p></div><div><h3 className="font-semibold">Your content</h3><p className="mt-1 text-sm text-slate-600">Your supplied content, logos and images, subject to third-party rights.</p></div><div><h3 className="font-semibold">Your website export</h3><p className="mt-1 text-sm text-slate-600">Download a portable static website from your account before your service ends.</p></div></div><p className="mt-5 text-sm text-slate-600">Platform code and proprietary tools are not included. Dynamic features must be reconnected when moving. <Link to="/terms" className="underline">Read the terms</Link>.</p></div></section>
        
        <section className="brand-shell brand-section c26-faq-section">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="brand-kicker">Common questions</p>
              <h2 className="mt-4">Your questions, answered.</h2>
            </div>
            <div className="border-t border-[#dfe2ea] lg:col-span-8">
              {faqs.map(([question, answer]) => (
                <details key={question} className="group border-b border-[#dfe2ea] px-5 py-5 sm:px-8">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-6 rounded-sm text-base font-semibold text-[#0F172A] outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-4 sm:text-lg">
                    {question}<span aria-hidden="true" className="shrink-0 text-xl text-[#1D4ED8] transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="max-w-2xl pb-2 pt-3 leading-7 text-[#526071]">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="c26-close" aria-labelledby="c26-close-title"><div className="brand-shell"><div><p className="!text-white/75 text-xs font-bold uppercase tracking-[.15em]">Ready when you are</p><h2 id="c26-close-title">Ready for a website that makes enquiries easier?</h2></div><div><p>Review a free preview. No card or obligation.</p><button type="button" onClick={() => go("/generate-preview", "Homepage closing free preview")}>See my free website preview <ArrowRight size={18} aria-hidden="true" /></button><Link to="/book-demo" className="mt-3 inline-block text-sm font-semibold text-white underline underline-offset-4">Prefer to talk first? Book a call</Link></div></div></section>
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
