import * as React from "react";
import type { WebsiteSection } from "../types";
import { resolveAccessibleThemeColors } from "../lib/colorContrast";

type PremiumHeroCompositionProps = {
  variant: string;
  section: WebsiteSection;
  businessName: string;
  descriptor: string;
  primaryColor: string;
  secondaryColor: string;
  displayFont: string;
  onAction: () => void;
  onImageError: (event: React.SyntheticEvent<HTMLImageElement>) => void;
};

const actionLabel = (section: WebsiteSection) => String(section.content?.ctaText || "Contact us");

export function PremiumHeroComposition({
  variant, section, businessName, descriptor, primaryColor, secondaryColor, displayFont, onAction, onImageError,
}: PremiumHeroCompositionProps) {
  const content = section.content || {};
  const image = String(content.imageUrl || "");
  const headline = String(content.headline || businessName);
  const subheadline = String(content.subheadline || "");
  const alt = String(content.imageAlt || businessName);
  const cta = actionLabel(section);
  const colors = resolveAccessibleThemeColors(primaryColor, secondaryColor);
  const brandStyle = { "--hero-primary": colors.primarySurface, "--hero-secondary": colors.secondarySurface, fontFamily: displayFont } as React.CSSProperties;
  const lightActionStyle = { backgroundColor: colors.primarySurface, color: colors.primaryForeground } as React.CSSProperties;
  const photo = (className: string) => image ? <img src={image} alt={alt} className={className} loading="eager" fetchPriority="high" referrerPolicy="no-referrer" onError={onImageError}/> : null;
  const button = <button type="button" onClick={onAction} className="mt-8 inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-white px-7 text-sm font-bold text-slate-950 shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">{cta}<span aria-hidden="true">↗</span></button>;

  if (variant === "hero_arch_frame") return (
    <section data-premium-hero={variant} className="relative isolate overflow-hidden bg-[#f4f1eb] px-6 py-16 text-slate-950 sm:px-10 lg:py-24" style={brandStyle}>
      <div className="pointer-events-none absolute -right-24 top-0 h-[34rem] w-[34rem] rounded-full opacity-20 blur-3xl" style={{background:primaryColor}}/>
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative z-10">
          <p className="text-xs font-bold uppercase tracking-[.28em]" style={{color:colors.primaryInk}}>{descriptor}</p>
          <h1 className="mt-6 max-w-3xl text-5xl font-semibold leading-[.98] tracking-[-.055em] sm:text-6xl lg:text-7xl">{headline}</h1>
          {subheadline && <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">{subheadline}</p>}
          <button type="button" onClick={onAction} className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-full px-7 text-sm font-bold shadow-lg" style={lightActionStyle}>{cta} <span aria-hidden="true">↗</span></button>
        </div>
        <div className="relative mx-auto aspect-[.88] w-full max-w-[34rem] overflow-hidden rounded-t-[48%] rounded-b-[2rem] border-[10px] border-white shadow-2xl sm:border-[14px]">
          {photo("absolute inset-0 h-full w-full object-cover")}
          {!image && <div className="absolute inset-0 bg-gradient-to-br from-slate-300 to-slate-500"/>}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/20 to-transparent"/>
        </div>
      </div>
    </section>
  );

  if (variant === "hero_diagonal_cut") return (
    <section data-premium-hero={variant} className="relative isolate overflow-hidden bg-slate-950 text-white" style={brandStyle}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_15%,var(--hero-secondary),transparent_42%),linear-gradient(120deg,#07111f,#172c40_58%,#101827)] opacity-95"/>
      <div className="relative mx-auto grid min-h-[680px] max-w-[90rem] lg:grid-cols-2">
        <div className="relative z-10 flex flex-col justify-center px-6 py-20 sm:px-12 lg:py-24 lg:pl-16 xl:pl-24">
          <p className="text-xs font-bold uppercase tracking-[.3em] text-white">{descriptor}</p>
          <h1 className="mt-6 max-w-3xl text-5xl font-semibold leading-[.96] tracking-[-.055em] sm:text-6xl lg:text-7xl">{headline}</h1>
          {subheadline && <p className="mt-6 max-w-xl text-lg leading-8 text-white/90">{subheadline}</p>}
          {button}
        </div>
        <div className="relative min-h-[380px] overflow-hidden lg:min-h-[680px]">
          {photo("absolute inset-0 h-full w-full object-cover [clip-path:polygon(14%_0,100%_0,100%_100%,0_100%)]")}
          {!image && <div className="absolute inset-0 bg-gradient-to-br from-slate-600 to-slate-900"/>}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/35 to-transparent"/>
        </div>
      </div>
    </section>
  );

  if (variant === "hero_gradient_statement") return (
    <section data-premium-hero={variant} className="relative isolate overflow-hidden bg-slate-950 px-6 py-24 text-white sm:px-10 lg:py-36" style={brandStyle}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_12%_20%,var(--hero-primary),transparent_45%),radial-gradient(ellipse_at_85%_80%,var(--hero-secondary),transparent_42%),linear-gradient(135deg,#080e1c,#101c31_55%,#090d18)]"/>
      <div className="pointer-events-none absolute inset-0 bg-slate-950/70"/>
      <div className="pointer-events-none absolute -right-24 top-1/2 h-[34rem] w-[34rem] -translate-y-1/2 rounded-full border border-white/10"/>
      <div className="pointer-events-none absolute right-[8%] top-[18%] h-64 w-64 rounded-full border border-white/10"/>
      <div className="relative mx-auto max-w-7xl">
        <p className="text-xs font-bold uppercase tracking-[.32em] text-white">{descriptor}</p>
        <h1 className="mt-8 max-w-6xl text-6xl font-semibold leading-[.91] tracking-[-.065em] sm:text-7xl lg:text-[6.8rem]">{headline}</h1>
        <div className="mt-10 flex flex-col justify-between gap-8 border-t border-white/20 pt-8 sm:flex-row sm:items-end">
          {subheadline && <p className="max-w-2xl text-lg leading-8 text-white/90">{subheadline}</p>}
          {button}
        </div>
      </div>
    </section>
  );

  return (
    <section data-premium-hero={variant} className="relative isolate overflow-hidden bg-[#eef1f4] px-6 py-16 text-slate-950 sm:px-10 lg:py-24" style={brandStyle}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_10%,var(--hero-secondary),transparent_42%)] opacity-25"/>
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.85fr_1.15fr]">
        <div className="relative z-10 lg:pr-4">
          <p className="text-xs font-bold uppercase tracking-[.28em]" style={{color:colors.primaryInk}}>{descriptor}</p>
          <h1 className="mt-6 max-w-3xl text-5xl font-semibold leading-[.96] tracking-[-.055em] sm:text-6xl lg:text-7xl">{headline}</h1>
          {subheadline && <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">{subheadline}</p>}
          <button type="button" onClick={onAction} className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-full px-7 text-sm font-bold shadow-lg" style={lightActionStyle}>{cta} <span aria-hidden="true">↗</span></button>
        </div>
        <div className="relative min-h-[420px] sm:min-h-[540px]">
          <div className="absolute inset-x-3 bottom-2 top-8 rotate-[-5deg] rounded-[2.5rem] opacity-90" style={{background:primaryColor}}/>
          <div className="absolute inset-x-0 bottom-8 top-0 rotate-[3deg] overflow-hidden rounded-[2.5rem] border-[8px] border-white shadow-2xl">
            {photo("h-full w-full object-cover")}
            {!image && <div className="h-full w-full bg-gradient-to-br from-slate-300 to-slate-600"/>}
          </div>
          <div className="absolute bottom-0 left-0 rounded-2xl border border-white/70 bg-white/90 px-5 py-4 shadow-xl backdrop-blur">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Designed around your business</p>
            <p className="mt-1 text-sm font-bold text-slate-900">{businessName}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
