import { useState, type ReactNode } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import "./demo-site-header.css";

export type DemoHeaderLink = { page: string; label: string };

type DemoSiteHeaderProps = {
  brand: ReactNode;
  links: DemoHeaderLink[];
  active: string;
  ctaLabel: string;
  ctaPage?: string;
  onNavigate: (page: string) => void;
  theme?: "cafe" | "editorial" | "organic" | "authority" | "bold" | "modern" | "hospitality" | "industrial" | "fitness" | "saas" | "automotive" | "playful" | "landscape" | "wellness" | "property" | "clinical" | "education" | "retail";
  interactive?: boolean;
};

export function DemoSiteHeader({
  brand,
  links,
  active,
  ctaLabel,
  ctaPage = "contact",
  onNavigate,
  theme = "editorial",
  interactive = true,
}: DemoSiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = (page: string) => {
    if (!interactive) return;
    onNavigate(page);
    setMenuOpen(false);
  };

  return (
    <header className={"demo-site-header demo-site-header--" + theme} data-theme={theme}>
      <button
        type="button"
        className="demo-site-header__brand"
        disabled={!interactive}
        onClick={() => navigate("home")}
        aria-label="Return to concept homepage"
      >
        {brand}
      </button>

      <nav className="demo-site-header__links" aria-label="Website navigation">
        {links.map((link) => (
          <button
            type="button"
            key={link.page}
            disabled={!interactive}
            onClick={() => navigate(link.page)}
            aria-current={active === link.page ? "page" : undefined}
            className={active === link.page ? "is-active" : ""}
          >
            {link.label}
          </button>
        ))}
      </nav>

      <div className="demo-site-header__actions">
        <button
          type="button"
          className="demo-site-header__cta"
          disabled={!interactive}
          onClick={() => navigate(ctaPage)}
        >
          <span>{ctaLabel}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="demo-site-header__menu"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((value) => !value)}
        >
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="demo-site-header__mobile" aria-label="Mobile website navigation">
          {links.map((link) => (
            <button type="button" key={link.page} disabled={!interactive} onClick={() => navigate(link.page)}>
              <span>{link.label}</span>
              {active === link.page && <span className="demo-site-header__current">Current page</span>}
            </button>
          ))}
          <button type="button" disabled={!interactive} onClick={() => navigate(ctaPage)}>
            <span>{ctaLabel}</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </nav>
      )}
    </header>
  );
}
