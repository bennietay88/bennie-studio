import { publicAuditDescription } from "../lib/publicAuditDescriptions";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import "motion/react";
import {
  Shield,
  Scale,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Button } from "./ui/button";
import { useNavigate } from "react-router-dom";
import { getPublicSiteConfig } from "../lib/publicSiteConfigCache";
import ReactMarkdown from "react-markdown";
import { Helmet } from "react-helmet-async";
import { DEFAULT_POLICIES } from "../constants/defaultPolicies";
import { PublicSiteFooter, PublicSiteHeader } from "./PublicSiteChrome";
import { COMMERCIAL_MARKETS, getMinimumTermMonths, getStoredMarket, type CommercialMarket } from "../lib/commercialPricing";
import { usePublicCommercialPricing } from "../hooks/usePublicCommercialPricing";

interface PolicyPageProps {
  type:
    | "privacy"
    | "terms"
    | "cookie"
    | "dpa"
    | "subprocessors"
    | "acceptable-use";
}

interface PolicyData {
  title: string;
  content: string;
  updatedAt?: string | number;
}

export function PolicyPage({ type }: PolicyPageProps) {
  const navigate = useNavigate();
  const [policy, setPolicy] = useState<PolicyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [commercialMarket] = useState<CommercialMarket>(() => getStoredMarket());
  const { products: commercialProducts, loading: commercialTermsLoading } = usePublicCommercialPricing(commercialMarket);

  const slugMap: Record<PolicyPageProps["type"], string> = {
    privacy: "privacy-policy",
    terms: "terms-of-service",
    cookie: "cookie-policy",
    dpa: "data-processing-agreement",
    subprocessors: "subprocessors",
    "acceptable-use": "acceptable-use-policy",
  };
  const slug = slugMap[type];

  useEffect(() => {
    const fetchPolicy = async () => {
      const defaultPolicy = DEFAULT_POLICIES.find((p) => p.slug === slug);
      const useDefaultPolicy = () => {
        if (!defaultPolicy) {
          setError(true);
          return;
        }
        setPolicy({
          title: defaultPolicy.title,
          content: defaultPolicy.content,
          updatedAt: new Date().toLocaleDateString(),
        });
        setError(false);
      };

      try {
        // Public policy content is served by the server-side allowlisted endpoint.
        // Do not query public.settings directly: it is intentionally not readable
        // by anon clients, and granting that access would expose unrelated settings.
        const publicConfig = await getPublicSiteConfig();
        const publishedPolicies = Array.isArray(publicConfig?.policies)
          ? publicConfig.policies
          : [];
        const foundPolicy: PolicyData | undefined = publishedPolicies.find(
          (candidate: any) => candidate?.slug === slug && candidate?.status === "published",
        );

        const hasLegacyTerms =
          slug === "terms-of-service" &&
          typeof foundPolicy?.content === "string" &&
          (foundPolicy.content.includes("AI Output Liability") ||
            foundPolicy.content.includes("structured AI Output") ||
            foundPolicy.content.includes("AI-driven managed website service") ||
            foundPolicy.content.includes("minimum six-month initial service term") ||
            foundPolicy.content.includes("12-month initial commitment"));

        if (foundPolicy && !hasLegacyTerms) {
          setPolicy(foundPolicy);
          setError(false);
        } else {
          useDefaultPolicy();
        }
      } catch (err) {
        // Keep legal pages available using the bundled policy if the public
        // configuration endpoint is temporarily unavailable.
        console.warn("Public policy endpoint unavailable; using bundled policy:", err);
        useDefaultPolicy();
      } finally {
        setLoading(false);
      }
    };

    void fetchPolicy();
  }, [slug]);

  const Icon = type === "privacy" || type === "cookie" ? Shield : Scale;
  const headingId = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const documentContent = policy?.content?.replace(/^#\s+[^\n]+\n+/, "") || "";
  const policyHeadings = documentContent
    .split("\n")
    .filter((line) => /^##\s+/.test(line))
    .map((line) => line.replace(/^##\s+/, "").trim());
  const managedCommitments = commercialProducts
    .filter((product) => ["personal-profile", "managed-website", "website-growth", "growth-partner"].includes(product.slug))
    .map((product) => ({
      slug: product.slug,
      name: product.name,
      months: getMinimumTermMonths(product.prices?.[0]),
    }));

  if (loading) {
    return (
      <div role="status" aria-label="Loading legal document" className="brand-public min-h-screen flex items-center justify-center bg-[#f8f8f5]">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error || !policy) {
    return (
      <div className="brand-public min-h-screen flex flex-col items-center justify-center bg-[#f8f8f5] p-4 text-center">
        <AlertCircle className="h-16 w-16 text-red-500 mb-4" />
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          Policy Not Found
        </h2>
        <p className="text-slate-600 mb-6">
          We couldn't load the requested legal document.
        </p>
        <Button onClick={() => navigate("/")}>Return Home</Button>
      </div>
    );
  }

  return (
    <div className="brand-public min-h-screen bg-[#f8f8f5] text-[#141821]">
      <Helmet>
        <title>{policy.title} | Bennie Studio</title>
        <meta name="description" content={publicAuditDescription(window.location.pathname, `${policy.title} for Bennie Studio managed website customers and visitors.`)} />
        <link rel="canonical" href={`${window.location.origin}${window.location.pathname}`} />
      </Helmet>
      <PublicSiteHeader />
      <main id="main-content">
        <section className="border-b border-[#dbe1ea] bg-[#f8f8f5] text-[#15191f]">
          <div className="brand-shell py-14 sm:py-20">
            <p className="brand-kicker !text-[#1741ed]">Legal & policy</p>
            <h1 className="mt-4 !text-[#15191f]">{policy.title}</h1>
            <p className="brand-copy mt-5 !text-[#526071]">This document explains the terms, data handling or platform rules that apply to Bennie Studio visitors and managed website customers.</p>
          </div>
        </section>
        <section className="brand-shell py-12 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,760px)] lg:justify-center">
            <aside className="hidden lg:block">
              <div className="sticky top-28">
                <p className="text-sm font-semibold">On this page</p>
                <nav className="mt-4 space-y-2">
                  {policyHeadings.map((heading) => <a key={heading} href={"#" + headingId(heading)} className="block text-sm leading-6 text-[#526071] hover:text-[#1741ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1741ed]">{heading}</a>)}
                </nav>
              </div>
            </aside>
            <article className="min-w-0">
              <details className="mb-8 border-y border-[#d8d9dc] py-4 lg:hidden">
                <summary className="cursor-pointer font-semibold">On this page</summary>
                <nav className="mt-4 space-y-2">{policyHeadings.map((heading)=><a key={heading} href={"#" + headingId(heading)} className="block text-sm text-[#526071]">{heading}</a>)}</nav>
              </details>
              {type === "terms" ? (
                <div className="mb-8 border border-indigo-200 bg-indigo-50 p-5">
                  <p className="text-xs font-black uppercase tracking-[0.12em] text-indigo-700">Current configured commitment · {COMMERCIAL_MARKETS[commercialMarket].label}</p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-slate-700">
                    These values are read live from the Products & Pricing catalogue. When an administrator changes a plan's minimum term, this notice, public pricing and new checkout sessions update from the same source of truth.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {commercialTermsLoading ? <span className="text-xs font-bold text-slate-500">Loading current commercial terms…</span> : managedCommitments.map((item) => (
                      <span key={item.slug} className="border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">{item.name}: {item.months === 0 ? "Month-to-month" : `${item.months} month${item.months === 1 ? "" : "s"}`}</span>
                    ))}
                  </div>
                  <p className="mt-3 text-xs font-semibold leading-5 text-slate-500">The plan/market term shown on the accepted order or proposal governs that specific order if it differs from the current catalogue.</p>
                </div>
              ) : null}
              <div className="legal-document prose prose-slate max-w-none prose-headings:font-semibold prose-a:text-[#1741ed] prose-a:underline">
                <ReactMarkdown components={{
                  h2: ({children}) => {
                    const text = React.Children.toArray(children).join("");
                    return <h2 id={headingId(text)}>{children}</h2>;
                  },
                }}>{documentContent}</ReactMarkdown>
              </div>
              <div className="mt-14 border-t border-[#d8d9dc] pt-6 text-sm text-[#526071]">
                <p>Bennie Studio · Legal and platform compliance</p>
                {policy.updatedAt ? <p className="mt-1">Last updated: {new Date(policy.updatedAt).toLocaleDateString()}</p> : null}
              </div>
            </article>
          </div>
        </section>
      </main>
      <PublicSiteFooter />
    </div>
  );}
