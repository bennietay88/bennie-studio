import test from "node:test";
import assert from "node:assert/strict";
import {
  applyInteriorHeroComposition,
  applyPremiumHeroComposition,
  getPremiumHeroComposition,
  getPreviewDesignPackIds,
  PREMIUM_HERO_COMPOSITIONS,
} from "../src/lib/previewDesignOptions.ts";

test("preview exposes every approved design pack, with the recommended pack first", () => {
  const ids = getPreviewDesignPackIds("clinical_authority");
  assert.equal(ids.length, 12);
  assert.equal(ids[0], "clinical_authority");
  assert.equal(new Set(ids).size, 12);
  assert.equal(getPreviewDesignPackIds("not-a-pack").length, 12);
});

test("preview generation applies a premium hero to interior pages but preserves the pack homepage", () => {
  const website: any = {
    id: "preview",
    businessId: "preview",
    status: "draft",
    theme: { primaryColor: "#123456", secondaryColor: "#ffffff", fontFamily: "Inter" },
    seo: { title: "Preview" },
    pages: [
      { id: "home", title: "Home", slug: "", sections: [{ id: "home-hero", type: "hero", content: { headline: "Home headline" }, settings: { variant: "pack_editorial" } }] },
      { id: "services", title: "Services", slug: "services", sections: [{ id: "services-hero", type: "hero", content: { headline: "Services headline" }, settings: { variant: "page_masthead" } }] },
    ],
  };

  const updated = applyInteriorHeroComposition(website, "hero_arch_frame");
  assert.equal(updated.pages[0].sections[0].settings.variant, "pack_editorial");
  assert.equal(updated.pages[1].sections[0].settings.variant, "hero_arch_frame");
  assert.equal(website.pages[1].sections[0].settings.variant, "page_masthead");
});

test("premium hero options are applied immutably to every page hero", () => {
  const website: any = {
    id: "preview",
    businessId: "preview",
    status: "draft",
    theme: { primaryColor: "#123456", secondaryColor: "#ffffff", fontFamily: "Inter" },
    seo: { title: "Preview" },
    pages: [
      { id: "home", title: "Home", slug: "", sections: [{ id: "home-hero", type: "hero", content: { headline: "Home headline" }, settings: { variant: "page_masthead" } }] },
      { id: "services", title: "Services", slug: "services", sections: [{ id: "services-hero", type: "hero", content: { headline: "Services headline" }, settings: { variant: "page_masthead" } }] },
    ],
  };

  const updated = applyPremiumHeroComposition(website, "hero_diagonal_cut");
  assert.equal(updated.pages[0].sections[0].settings.variant, "hero_diagonal_cut");
  assert.equal(updated.pages[1].sections[0].settings.variant, "hero_diagonal_cut");
  assert.equal(website.pages[0].sections[0].settings.variant, "page_masthead");
  assert.equal(website.pages[1].sections[0].settings.variant, "page_masthead");
  assert.equal(getPremiumHeroComposition(updated), "hero_diagonal_cut");
  assert.equal(PREMIUM_HERO_COMPOSITIONS.length, 4);
});
