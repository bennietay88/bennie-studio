import test from "node:test";
import assert from "node:assert/strict";
import {
  applyInteriorHeroComposition,
  applyPremiumDesignCapability,
  applyPremiumHeroComposition,
  getPremiumDesignCapabilityValue,
  getPremiumHeroComposition,
  getPreviewDesignPackIds,
  PREMIUM_DESIGN_CAPABILITIES,
  PREMIUM_HERO_COMPOSITIONS,
  PREVIEW_DESIGN_DIRECTION_LIMIT,
} from "../src/lib/previewDesignOptions.ts";

test("preview exposes three curated design directions, with the recommended pack first", () => {
  const ids = getPreviewDesignPackIds("clinical_authority");
  assert.equal(PREVIEW_DESIGN_DIRECTION_LIMIT, 3);
  assert.equal(ids.length, 3);
  assert.equal(ids[0], "clinical_authority");
  assert.equal(new Set(ids).size, 3);
  assert.equal(getPreviewDesignPackIds("not-a-pack").length, 3);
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


test("the four premium capabilities update live website theme settings immutably", () => {
  const website: any = {
    id: "preview",
    businessId: "preview",
    status: "draft",
    theme: {
      primaryColor: "#123456",
      secondaryColor: "#ffffff",
      fontFamily: "Inter, sans-serif",
      typographyProfile: "modern_professional",
      spacingProfile: "balanced",
      imageProfile: "clean",
      motionProfile: "subtle",
    },
    seo: { title: "Preview" },
    pages: [],
  };

  assert.deepEqual(
    PREMIUM_DESIGN_CAPABILITIES.map((capability) => capability.id),
    ["typography", "section-rhythm", "image-treatment", "motion"],
  );
  assert.equal(PREMIUM_DESIGN_CAPABILITIES.length, 4);

  const editorial = applyPremiumDesignCapability(website, "typography", "authority");
  assert.equal(editorial.theme.typographyProfile, "authority");
  assert.equal(editorial.theme.displayFont, "'Source Serif 4', serif");
  assert.equal(editorial.theme.bodyFont, "'Source Sans 3', sans-serif");
  assert.equal(getPremiumDesignCapabilityValue(editorial, "typography"), "authority");

  const spacious = applyPremiumDesignCapability(editorial, "section-rhythm", "immersive");
  assert.equal(spacious.theme.spacingProfile, "immersive");
  assert.equal(spacious.theme.layoutDensity, "immersive");
  assert.equal(getPremiumDesignCapabilityValue(spacious, "section-rhythm"), "immersive");

  const documentary = applyPremiumDesignCapability(spacious, "image-treatment", "documentary");
  assert.equal(documentary.theme.imageProfile, "documentary");
  assert.equal(getPremiumDesignCapabilityValue(documentary, "image-treatment"), "documentary");

  const still = applyPremiumDesignCapability(documentary, "motion", "none");
  assert.equal(still.theme.motionProfile, "none");
  assert.equal(getPremiumDesignCapabilityValue(still, "motion"), "none");

  assert.equal(website.theme.typographyProfile, "modern_professional");
  assert.equal(website.theme.spacingProfile, "balanced");
  assert.equal(website.theme.imageProfile, "clean");
  assert.equal(website.theme.motionProfile, "subtle");
  assert.notEqual(still, website);
  assert.notEqual(still.theme, website.theme);
  assert.equal(applyPremiumDesignCapability(still, "motion", "not-an-option"), still);
});
