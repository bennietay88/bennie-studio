import React from "react";
import "./specialist-niche.css";
import { resolveAccessibleThemeColors } from "../../lib/colorContrast";
import { normaliseSpecialistNicheExperience, type SpecialistEntry, type SpecialistNicheExperience, type SpecialistPerson } from "./model";

const safeImage = (value?: string) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, window.location.origin);
    return ["https:", "http:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
};

function EntryCard({ item, kind }: { item: SpecialistEntry; kind: string }) {
  const image = safeImage(item.imageUrl);
  return (
    <article className={"specialist-entry specialist-entry-" + kind}>
      {image && <img src={image} alt="" loading="lazy" />}
      <div className="specialist-entry-copy">
        {item.meta && <p className="specialist-entry-meta">{item.meta}</p>}
        <h3>{item.title}</h3>
        {item.description && <p>{item.description}</p>}
      </div>
    </article>
  );
}

function PersonCard({ person }: { person: SpecialistPerson }) {
  const image = safeImage(person.imageUrl);
  return (
    <article className="specialist-person">
      {image && <img src={image} alt="" loading="lazy" />}
      <div>
        <h3>{person.name || person.role}</h3>
        {person.role && <p className="specialist-entry-meta">{person.role}</p>}
        {person.credentials && <p>{person.credentials}</p>}
      </div>
    </article>
  );
}

type Props = {
  value: SpecialistNicheExperience;
  businessName: string;
  headline: string;
  description?: string;
  heroImage?: string;
  primaryColor?: string;
  secondaryColor?: string;
  onAction: () => void;
};

export function SpecialistNicheSite({ value, businessName, headline, description, heroImage, primaryColor, secondaryColor, onAction }: Props) {
  const data = normaliseSpecialistNicheExperience(value);
  if (!data) return null;
  const image = safeImage(heroImage);
  const colors = resolveAccessibleThemeColors(primaryColor, secondaryColor);
  const palette = {
    "--specialist-accent": colors.primaryInk,
    "--specialist-hero-accent": colors.primaryInk,
    "--specialist-paper": "#f8fafc",
    "--specialist-on-paper": "#172033",
    "--specialist-muted": "#526071",
    "--specialist-action-surface": colors.primarySurface,
    "--specialist-action-text": colors.primaryForeground,
  } as React.CSSProperties;
  const kind = data.kind;
  return (
    <section className={"specialist-experience specialist-" + kind} style={palette} aria-label={businessName + " specialist website experience"}>
      <div className="specialist-shell">
        <div className="specialist-hero">
          <div className="specialist-hero-copy">
            <p className="specialist-eyebrow">{data.eyebrow}</p>
            <h1>{headline || data.title}</h1>
            <p className="specialist-intro">{description || data.intro}</p>
            <button type="button" className="specialist-action" onClick={onAction}>{data.actionLabel || "Contact us"}</button>
          </div>
          {image && <div className="specialist-hero-image"><img src={image} alt="" loading="eager" /></div>}
        </div>

        {data.primaryItems.length > 0 && (
          <section className="specialist-section">
            <div className="specialist-section-heading"><p>{data.eyebrow}</p><h2>{data.primaryTitle}</h2></div>
            <div className="specialist-primary-grid">
              {data.primaryItems.map((item, index) => <EntryCard key={index} item={item} kind={kind} />)}
            </div>
          </section>
        )}

        {data.secondaryItems.length > 0 && (
          <section className="specialist-section specialist-secondary">
            <div className="specialist-section-heading"><p>{kind === "contractor" ? "Work and examples" : data.eyebrow}</p><h2>{data.secondaryTitle}</h2></div>
            <div className="specialist-secondary-grid">
              {data.secondaryItems.map((item, index) => <EntryCard key={index} item={item} kind={kind} />)}
            </div>
          </section>
        )}

        {data.people.length > 0 && (
          <section className="specialist-section specialist-people">
            <div className="specialist-section-heading"><p>People</p><h2>{data.peopleTitle}</h2></div>
            <div className="specialist-people-grid">
              {data.people.map((person, index) => <PersonCard key={index} person={person} />)}
            </div>
          </section>
        )}

        <div className="specialist-bottom-cta">
          <div><p className="specialist-eyebrow">{businessName}</p><h2>{data.actionLabel}</h2></div>
          <button type="button" className="specialist-action" onClick={onAction}>{data.actionLabel}</button>
        </div>
      </div>
    </section>
  );
}
