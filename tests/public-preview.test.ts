import test from "node:test";
import assert from "node:assert/strict";
import { buildPublicPreviewProfile, extractPreviewEvidenceUrls } from "../server/publicPreview.ts";
import { buildPagesFromBlueprint, inferBlueprintNiche } from "../src/constants/pageBlueprints.ts";
import { buildInstantPreviewContent } from "../src/lib/instantPreviewContent.ts";

test("public preview intake extracts business facts without AI", () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Acme Heating | Nottingham</title>
        <meta name="description" content="Boiler repairs and servicing across Nottingham.">
        <meta property="og:image" content="/hero.jpg">
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "Plumber",
            "name": "Acme Heating",
            "telephone": "0115 555 0101",
            "email": "hello@acme.example",
            "address": {
              "@type": "PostalAddress",
              "addressLocality": "Nottingham",
              "addressRegion": "Nottinghamshire",
              "addressCountry": "GB"
            }
          }
        </script>
      </head>
      <body>
        <h1>Boiler Repairs in Nottingham</h1>
        <h2>Boiler Servicing</h2>
        <a href="/services/boiler-installation">Boiler Installation</a>
      </body>
    </html>
  `;

  const profile = buildPublicPreviewProfile({
    html,
    finalUrl: "https://acme.example/",
  });

  assert.equal(profile.businessName, "Acme Heating");
  assert.equal(profile.contactPhone, "0115 555 0101");
  assert.equal(profile.contactEmail, "hello@acme.example");
  assert.equal(profile.location, "Nottingham, Nottinghamshire, GB");
  assert.ok(profile.services.includes("Boiler Repairs in Nottingham"));
  assert.ok(profile.services.includes("Boiler Servicing"));
  assert.ok(profile.services.includes("Boiler Installation"));
  assert.equal(profile.heroImage, "https://acme.example/hero.jpg");
  assert.equal(profile.aiUsed, false);
  assert.equal(profile.estimatedAiCostUsd, 0);
});

test("public preview falls back to submitted business facts", () => {
  const profile = buildPublicPreviewProfile({
    html: "<html><head><title></title></head><body><p>Welcome</p></body></html>",
    finalUrl: "https://example.test/",
    fallbackBusinessName: "Bennie Example",
    fallbackLocation: "Kuala Lumpur",
    fallbackMainService: "Website Design",
  });

  assert.equal(profile.businessName, "Bennie Example");
  assert.equal(profile.location, "Kuala Lumpur");
  assert.deepEqual(profile.services, ["Website Design"]);
  assert.equal(profile.estimatedAiCostUsd, 0);
});


test("public preview ignores audience headings and keeps a concise website service", () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Lead Generation Website Design Malaysia | Bennie Tay</title>
        <meta name="description" content="Bennie Studio designs and manages conversion-focused websites for service businesses, built to generate more enquiries.">
      </head>
      <body>
        <a href="/">Bennie Studio <span>BY BENNIE TAY</span></a>
        <h1>Turn your business information into more enquiries.</h1>
        <h2>Cleaning companies</h2>
        <h2>Tuition and education centres</h2>
        <h2>Accounting and bookkeeping firms</h2>
        <h3>Managed Website</h3>
        <h2>Your Managed Website Team, Without Hiring One.</h2>
        <h2>A better website for a growing business.</h2>
        <h3>Managed Lead-Generation Website</h3>
        <h3>Website Audit</h3>
        <a href="/services">See my cleaning website direction</a>
      </body>
    </html>
  `;

  const profile = buildPublicPreviewProfile({
    html,
    finalUrl: "https://bennietay.com/",
    fallbackLocation: "Kuala Lumpur",
  });

  assert.equal(profile.businessName, "Bennie Studio");
  assert.equal(profile.services[0], "Managed website services");
  assert.ok(!profile.services.some((service) => /cleaning companies/i.test(service)));
  assert.ok(!profile.services.some((service) => /education centres/i.test(service)));
  assert.ok(!profile.services.some((service) => /bookkeeping firms/i.test(service)));
  assert.ok(!profile.services.some((service) => /direction/i.test(service)));
  assert.ok(!profile.services.some((service) => /without hiring/i.test(service)));
  assert.ok(!profile.services.some((service) => /better website for a growing business/i.test(service)));
  assert.ok(profile.services.some((service) => /managed lead-generation website/i.test(service)));
  assert.ok(profile.services.some((service) => /website audit/i.test(service)));
});


test("preview evidence discovery follows useful same-origin pages only", () => {
  const html = `
    <a href="/services">Services</a>
    <a href="/reviews">Customer Reviews</a>
    <a href="/about">About us</a>
    <a href="https://example.test/contact">Contact</a>
    <a href="https://other.test/reviews">External Reviews</a>
    <a href="/blog">Blog</a>
  `;
  assert.deepEqual(extractPreviewEvidenceUrls(html, "https://example.test/", 4), [
    "https://example.test/services",
    "https://example.test/reviews",
    "https://example.test/about",
    "https://example.test/contact",
  ]);
});


test("public preview extracts testimonials from evidence HTML", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html><head><title>Example Plumbing</title></head><body>
        <h1>Emergency Plumbing</h1>
        <blockquote>They arrived quickly, explained the repair clearly, and fixed the leak the same day.</blockquote>
        <div class="customer-review">Professional service from first call through completion. We would use them again.</div>
      </body></html>
    `,
    finalUrl: "https://example.test/",
  });
  assert.equal(profile.testimonials.length, 2);
  assert.match(profile.testimonials[0], /arrived quickly/i);
  assert.match(profile.testimonials[1], /Professional service/i);
});


test("public preview extracts explicit conversion evidence without inventing claims", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html><head><title>Northside Heating</title>
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"LocalBusiness","name":"Northside Heating","foundingDate":"2008","areaServed":[{"@type":"City","name":"Leeds"},{"@type":"City","name":"Bradford"}]}
      </script>
      </head><body>
        <h1>Boiler repair and installation</h1>
        <p>Gas Safe registered engineers. 10-year workmanship warranty.</p>
        <a href="/contact">Request a Quote</a>
      </body></html>
    `,
    finalUrl: "https://northside.example/",
  });
  assert.deepEqual(profile.serviceAreas, ["Leeds", "Bradford"]);
  assert.ok(profile.credentials.some((item) => /registered/i.test(item)));
  assert.match(profile.yearsInBusiness, /2008/);
  assert.ok(profile.guarantees.some((item) => /warranty/i.test(item)));
  assert.equal(profile.primaryCta, "Request a Quote");
});


test("public preview preserves useful source branding and hero content", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <!doctype html>
      <html>
        <head>
          <title>Harbour Dental | Family Dentist</title>
          <meta name="description" content="Gentle family dental care with clear treatment options and online appointments.">
          <meta name="theme-color" content="#167c8c">
          <meta property="og:image" content="/images/clinic-hero.jpg">
          <style>:root { --accent-color: #e2b96f; }</style>
          <script type="application/ld+json">
            {
              "@context":"https://schema.org",
              "@type":"Dentist",
              "name":"Harbour Dental",
              "logo":"/images/logo.svg"
            }
          </script>
        </head>
        <body>
          <h1>Comfortable Dentistry for the Whole Family</h1>
          <p>Modern treatment, a calm clinic experience, and straightforward advice from your first visit.</p>
          <img src="/images/logo.svg" alt="Harbour Dental logo">
          <img src="/images/clinic-hero.jpg" alt="Treatment room">
          <img src="/images/team.jpg" alt="Dental team">
        </body>
      </html>
    `,
    finalUrl: "https://harbour.example/",
  });

  assert.equal(profile.logoUrl, "https://harbour.example/images/logo.svg");
  assert.equal(profile.brandColor, "#167c8c");
  assert.equal(profile.accentColor, "#e2b96f");
  assert.equal(profile.heroHeadline, "Comfortable Dentistry for the Whole Family");
  assert.match(profile.heroSubheadline, /Modern treatment/);
  assert.equal(profile.heroImage, "https://harbour.example/images/clinic-hero.jpg");
  assert.equal(profile.secondaryImage, "https://harbour.example/images/team.jpg");
});

test("public preview decodes numeric HTML entities in source facts", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html><head>
        <title>Harbour &#8211; Dental</title>
        <meta name="description" content="Care &#x2013; with clear treatment options.">
      </head><body>
        <h1>Harbour &#8211; Dental</h1>
      </body></html>
    `,
    finalUrl: "https://harbour.example/",
  });

  assert.equal(profile.businessName, "Harbour");
  assert.match(profile.description, /Care – with clear treatment options/);
  assert.equal(profile.heroHeadline, "Harbour – Dental");
});


test("public preview decodes numeric entities and extracts human business DNA", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html>
        <head>
          <title>The Podiatry Centre &#8211; Singapore</title>
          <meta name="description" content="Established podiatry care in Singapore.">
          <script type="application/ld+json">
            {
              "@context":"https://schema.org",
              "@graph":[
                {"@type":"MedicalBusiness","name":"The Podiatry Centre"},
                {"@type":"Person","name":"Mr Ty","jobTitle":"Podiatrist","description":"Experienced podiatrist providing clinical care.","image":"/ty.jpg"}
              ]
            }
          </script>
        </head>
        <body>
          <h1>The Podiatry Centre &#8211; Singapore</h1>
          <p>Established in 1995 as one of Singapore's early specialist podiatry practices.</p>
          <h2>Featured in the press</h2>
          <a href="/articles/straits-times">Straits Times newspaper interview</a>
          <blockquote>Professional care and careful adjustments made a real difference to my running.</blockquote>
          <img src="/clinic.jpg" width="1200" height="800" alt="Podiatry clinic">
        </body>
      </html>
    `,
    finalUrl: "https://podiatry.example/",
  });

  assert.equal(profile.heroHeadline.includes("&#8211;"), false);
  assert.equal(profile.heroHeadline, "The Podiatry Centre – Singapore");
  assert.equal(profile.people.length, 1);
  assert.equal(profile.people[0].name, "Mr Ty");
  assert.equal(profile.people[0].role, "Podiatrist");
  assert.ok(profile.historyItems.some((item) => /Established in 1995/i.test(item)));
  assert.ok(profile.pressItems.some((item) => /Straits Times/i.test(item)));
  assert.equal(profile.businessDNA.humanLed, true);
  assert.equal(profile.businessDNA.heritageRich, true);
  assert.equal(profile.businessDNA.typographyStyle, "heritage");
  assert.ok(profile.businessDNA.identityScore >= 50);
});


test("public preview recovers a practitioner from legacy page context", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html><head><title>Legacy Podiatry Practice</title></head><body>
        <h1>Specialist Podiatry Care</h1>
        <section>
          <img src="/ty.jpg" width="480" height="600" alt="">
          <h2>First Podiatrist in Singapore</h2>
          <p>Ty has a deep well of experience in all areas of podiatric practice and has treated patients for many years.</p>
        </section>
      </body></html>
    `,
    finalUrl: "https://legacy-podiatry.example/",
  });

  assert.ok(profile.people.some((person) => person.name === "Ty"));
  assert.ok(profile.people.some((person) => /Podiatrist/i.test(person.role || "")));
  assert.equal(profile.businessDNA.humanLed, true);
});


test("public preview prefers an actual hero image over generic social imagery", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html>
        <head>
          <title>Example Clinic</title>
          <meta property="og:image" content="/social-card.jpg">
        </head>
        <body>
          <img src="/small-office.jpg" width="480" height="320" alt="Office">
          <img class="homepage-hero-image" src="/real-hero.jpg" width="1440" height="900" loading="eager" alt="Clinic team">
          <h1>Care designed around you</h1>
        </body>
      </html>
    `,
    finalUrl: "https://clinic.example/",
  });

  assert.equal(profile.heroImage, "https://clinic.example/real-hero.jpg");
});


test("public preview rejects reviewer metadata masquerading as a testimonial", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html><head><title>Smile Clinic</title></head><body>
        <h1>Gentle dental care</h1>
        <div class="customer-review">Crystal Wong 7 months ago</div>
        <div class="customer-review">The dentist explained every step clearly and the whole visit felt calm and professional.</div>
      </body></html>
    `,
    finalUrl: "https://smile.example/",
  });

  assert.equal(profile.testimonials.length, 1);
  assert.match(profile.testimonials[0], /explained every step/i);
});

test("public preview extracts source FAQ questions and about copy", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html>
        <head><title>Harbour Dental</title><meta name="description" content="Family dental care."></head>
        <body>
          <h1>Family dentistry</h1>
          <h2>About our clinic</h2>
          <p>Harbour Dental provides preventive and restorative dental care with a calm, patient-first approach.</p>
          <h3>Do you accept new patients?</h3>
          <p>Yes. New patients can contact the clinic to arrange a first appointment.</p>
          <h3>How do I book an appointment?</h3>
          <p>Use the appointment request form or call the clinic during opening hours.</p>
        </body>
      </html>
    `,
    finalUrl: "https://harbour.example/",
  });

  assert.match(profile.aboutText, /preventive and restorative dental care/i);
  assert.deepEqual(profile.faqs, [
    "Do you accept new patients?",
    "How do I book an appointment?",
  ]);
  assert.equal(profile.faqItems.length, 2);
  assert.match(profile.faqItems[0].answer, /New patients can contact/i);
});


test("public preview skips illustration-like secondary images", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html>
        <head><title>Smile Clinic</title></head>
        <body>
          <img class="homepage-hero-image" src="/hero.jpg" width="1440" height="900" alt="Clinic team">
          <img src="/tooth-illustration.png" width="1000" height="700" alt="Tooth illustration">
          <img class="about-clinic-team" src="/team-photo.jpg" width="1200" height="800" alt="Clinic team">
          <h1>Comfortable dental care</h1>
        </body>
      </html>
    `,
    finalUrl: "https://smile.example/",
  });

  assert.equal(profile.secondaryImage, "https://smile.example/team-photo.jpg");
  assert.doesNotMatch(profile.secondaryImage, /illustration/i);
});


test("public preview preserves factual descriptions next to service headings", () => {
  const profile = buildPublicPreviewProfile({
    html: `
      <html><head><title>Harbour Dental</title></head><body>
        <h1>Family dental care</h1>
        <h2>Teeth Whitening</h2>
        <p>Professional whitening options are explained after an assessment so patients understand the available approach.</p>
        <h2>Dental Implants</h2>
        <p>Implant consultations cover suitability, treatment stages and the next steps before any procedure is planned.</p>
      </body></html>
    `,
    finalUrl: "https://harbour.example/",
  });

  assert.deepEqual(profile.serviceDetails, [
    {
      title: "Teeth Whitening",
      description: "Professional whitening options are explained after an assessment so patients understand the available approach.",
    },
    {
      title: "Dental Implants",
      description: "Implant consultations cover suitability, treatment stages and the next steps before any procedure is planned.",
    },
  ]);
});


test("public preview does not trust a stale localStorage lead id", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/components/PublicMarketingPages.tsx", "utf8");

  assert.doesNotMatch(source, /canReuseExistingLead/);
  assert.match(source, /leadResult = await submitPlatformLead\(\{/);
  assert.match(source, /deduplicates by previewId \+ email/);
});


test("other local service previews use the contractor blueprint family", () => {
  assert.equal(inferBlueprintNiche("Other Local Service Business handyman repairs"), "contractor");
  assert.equal(inferBlueprintNiche("Plumbing and electrical services"), "contractor");
  assert.equal(inferBlueprintNiche("Roofing company"), "contractor");
});

test("generated previews use bundled concept assets and recover failed image loads", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const previewSource = readFileSync("src/components/PublicMarketingPages.tsx", "utf8");
  const rendererSource = readFileSync("src/components/WebsiteRenderer.tsx", "utf8");

  // Asset family is local, avoiding hotlinked stock photography or a retired file.
  assert.match(previewSource, /const resolvePreviewStockAsset =/);
  const conceptImages = [
    "concept-clinic-v2.jpg", "concept-beauty-v2.jpg",
    "concept-education-v2.jpg", "concept-renovation-v2.jpg",
    "concept-professional-v2.jpg",
  ];
  for (const image of conceptImages) {
    assert.ok(previewSource.includes(`/template-assets/${image}`), `Preview resolver missing ${image}`);
    assert.ok(existsSync(`public/template-assets/${image}`), `Bundled preview image missing: ${image}`);
  }
  assert.match(previewSource, /heroFallbackImageUrl: sourceHeroIsIllustrative \? previewStoryImage : undefined/);
  assert.match(previewSource, /storyFallbackImageUrl: sourceStoryIsIllustrative \? previewStockImage : undefined/);
  assert.match(rendererSource, /applySectionImageFallback/);
  assert.match(rendererSource, /fallbackImageUrl/);
});


test("existing-site redesigns use only relevant source imagery or labelled category fallbacks", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/components/PublicMarketingPages.tsx", "utf8");
  assert.match(source, /const sourceHeroCandidate = isUsableSourcePhoto\(profile\.heroImage\) \? profile\.heroImage : ""/);
  assert.match(source, /const sourceHeroImage = previewMode === "website"[\s\S]{0,160}\|\| previewStockImage/);
  assert.match(source, /const sourceHeroIsIllustrative = previewMode === "business" \|\| \(!sourceHeroCandidate && sourceImages\.length === 0\)/);
  assert.match(source, /heroImageIllustrative: sourceHeroIsIllustrative/);
  assert.match(source, /storyImageIllustrative: sourceStoryIsIllustrative/);
  assert.match(source, /heroFallbackImageUrl: sourceHeroIsIllustrative \? previewStoryImage : undefined/);
  assert.match(source, /storyFallbackImageUrl: sourceStoryIsIllustrative \? previewStockImage : undefined/);
  assert.ok(source.includes("&& !/(?:logo|icon|avatar|badge|sprite|favicon|illustration|vector|drawing|placeholder|symbol|clipart|process|step|diagram|graphic)/i.test(url);"));
});


test("source-driven previews prioritise real identity over generic filler sections", () => {
  const pages = buildPagesFromBlueprint({
    businessName: "Example Dental",
    nicheId: "dental-clinic-v1",
    nicheName: "Dental Clinic",
    plan: "business",
    maxPages: 5,
    mainService: "General Dentistry",
    targetCustomer: "patients",
    location: "Singapore",
    ctaPreference: "Book Appointment",
    services: ["General Dentistry", "Teeth Whitening"],
    description: "A local dental clinic.",
    aboutText: "We provide general dental care.",
    sourceDriven: true,
    contactEmail: "hello@example.com",
    contactPhone: "6512345678",
    testimonials: ["Helpful and professional care from first visit to follow-up."],
    faqItems: [{ question: "Do you take bookings?", answer: "Yes." }],
    localProof: "Registered clinic",
    teamMembers: [{ name: "Dr Jane Tan", role: "Podiatrist", imageUrl: "https://example.test/jane.jpg" }],
    historyItems: ["Established in 1998 as one of the early specialist podiatry practices in Singapore."],
    businessDNA: { humanLed: true, heritageRich: true, proofRich: true, imageRich: true, identityScore: 82, typographyStyle: "heritage" },
    generationMode: "premium",
  });
  const home = pages.find((page) => page.slug === "")!;
  const types = home.sections.filter((section) => section.isVisible !== false).map((section) => section.type);

  assert.deepEqual(types, ["hero", "services", "team", "testimonials", "proof", "about", "faq", "cta"]);
  assert.equal(types.includes("features"), false);
  assert.equal(types.includes("contact"), false);
  assert.equal(home.sections.find((section) => section.type === "team")?.content?.title, "Meet Your Podiatrist");
  assert.equal(home.sections.find((section) => section.type === "testimonials")?.content?.title, "What Patients Say");
  assert.equal(home.sections.find((section) => section.type === "proof")?.content?.title, "A Practice With a Story");
});

test("preview lets users auto-detect or override customer brand colours", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/components/PublicMarketingPages.tsx", "utf8");

  assert.match(source, /brandColorMode/);
  assert.match(source, /Auto-detect/);
  assert.match(source, /Custom colours/);
  assert.match(source, /primaryColor: form\.brandPrimaryColor/);
  assert.match(source, /secondaryColor: form\.brandAccentColor/);
});


test("sparse source websites are expanded into useful non-fabricated sections", () => {
  const pages = buildPagesFromBlueprint({
    businessName: "Sparse Handyman Co",
    nicheId: "service-pro-v1",
    nicheName: "Other Local Service Business handyman",
    plan: "business",
    maxPages: 5,
    mainService: "Handyman Services",
    targetCustomer: "homeowners",
    location: "Singapore",
    ctaPreference: "Request a Quote",
    sourceDriven: true,
    contactEmail: "hello@example.com",
    generationMode: "premium",
    heroFallbackImageUrl: "/template-assets/flagship-renovation.jpg",
    storyFallbackImageUrl: "/template-assets/flagship-renovation.jpg",
  });

  assert.equal(pages.length, 5);
  assert.deepEqual(pages.map((page) => page.slug), ["", "services", "about", "faq", "quote"]);

  const home = pages[0];
  const homeTypes = home.sections.filter((section) => section.isVisible !== false).map((section) => section.type);
  for (const required of ["hero", "features", "services", "about", "faq", "cta"] as const) {
    assert.ok(homeTypes.includes(required), `expected home to include ${required}`);
  }
  assert.equal(homeTypes.includes("contact"), false, "contact form belongs on the dedicated conversion page");

  const about = pages.find((page) => page.slug === "about")!;
  const aboutSection = about.sections.find((section) => section.type === "about")!;
  assert.match(String(aboutSection.content?.text || ""), /Sparse Handyman Co/);
  assert.equal(aboutSection.content?.contentSource, "inferred");

  const faq = pages.find((page) => page.slug === "faq")!;
  const faqSection = faq.sections.find((section) => section.type === "faq")!;
  assert.ok(Array.isArray(faqSection.content?.items));
  assert.ok(faqSection.content.items.length >= 3);
  assert.match(String(faqSection.content.items[0]?.answer || ""), /contact|enquiry|team/i);
});

test("sparse previews do not invent evidence-only sections", () => {
  const pages = buildPagesFromBlueprint({
    businessName: "No Proof Business",
    nicheId: "service-pro-v1",
    nicheName: "Local Service",
    plan: "business",
    maxPages: 5,
    mainService: "Repairs",
    targetCustomer: "customers",
    location: "Kuala Lumpur",
    ctaPreference: "Contact Us",
    sourceDriven: true,
    generationMode: "premium",
  });

  const allVisible = pages.flatMap((page) => page.sections.filter((section) => section.isVisible !== false));
  assert.equal(allVisible.some((section) => section.type === "testimonials"), false);
  assert.equal(allVisible.some((section) => section.type === "proof"), false);
});


test("sparse source-driven previews still render complete five-section pages without inventing evidence", () => {
  const pages = buildPagesFromBlueprint({
    businessName: "Plain Source Business",
    nicheId: "renovation-contractor-v1",
    nicheName: "Renovation Contractor",
    plan: "business",
    maxPages: 5,
    mainService: "Kitchen renovation",
    targetCustomer: "homeowners",
    location: "Kuala Lumpur",
    ctaPreference: "Request a Quote",
    sourceDriven: true,
    generationMode: "brand_led",
  });

  assert.equal(pages.length, 5);
  for (const page of pages) {
    const visible = page.sections.filter((section) => section.isVisible !== false);
    const minimumVisibleSections = /^(quote|appointment|contact|book-call|consultation|reservation|admissions?)$/.test(page.slug) ? 4 : 5;
    assert.ok(
      visible.length >= minimumVisibleSections,
      `${page.title} should render at least ${minimumVisibleSections} useful sections; got ${visible.map((section) => section.type).join(", ")}` ,
    );
    assert.equal(
      visible.some((section) => section.type === "testimonials" || section.type === "proof" || section.type === "team"),
      false,
      `${page.title} must not fabricate reviews, proof or staff profiles`,
    );
  }

  const service = pages.find((page) => page.slug === "services")!;
  const about = pages.find((page) => page.slug === "about")!;
  const info = pages.find((page) => page.slug === "faq")!;
  const contact = pages.find((page) => page.slug === "quote")!;
  assert.ok(service.sections.some((section) => section.type === "services"));
  assert.ok(service.sections.some((section) => section.type === "features"));
  assert.ok(about.sections.some((section) => section.type === "about"));
  assert.ok(about.sections.some((section) => section.type === "benefits"));
  assert.ok(info.sections.some((section) => section.type === "faq"));
  assert.ok(info.sections.some((section) => section.type === "features"));
  assert.equal(contact.sections.filter((section) => section.type === "contact" && section.isVisible !== false).length, 1);
});

test("restaurant visit information renders as editorial content, not a second contact form", () => {
  const pages = buildPagesFromBlueprint({
    businessName: "Seasonal Table",
    nicheId: "restaurant-v1",
    nicheName: "Restaurant",
    plan: "business",
    maxPages: 5,
    mainService: "Seasonal dining",
    targetCustomer: "local diners",
    location: "Bangsar",
    ctaPreference: "Reserve Table",
    generationMode: "brand_led",
  });
  const reservation = pages.find((page) => page.slug === "reservation")!;
  const locationSection = reservation.sections.find((section) =>
    section.type === "text_content" && section.content?.title === "Plan Your Visit"
  );

  assert.ok(locationSection, "reservation page should include distinct visit information");
  assert.match(String(locationSection.content?.body || ""), /Bangsar/);
  assert.match(String(locationSection.content?.body || ""), /opening hours|directions|reservation/i);
  assert.equal(
    reservation.sections.filter((section) => section.type === "contact" && section.isVisible !== false).length,
    1,
    "the reservation page should contain only its intentional enquiry form",
  );
});

test("source-driven previews keep exactly one contact form on the conversion page", () => {
  const pages = buildPagesFromBlueprint({
    businessName: "Example Local Service",
    nicheId: "service-pro-v1",
    nicheName: "Other Local Service Business handyman",
    plan: "business",
    maxPages: 5,
    mainService: "Handyman Services",
    targetCustomer: "homeowners",
    location: "Singapore",
    ctaPreference: "Request a Quote",
    sourceDriven: true,
    contactEmail: "contact@localservice.test",
    generationMode: "premium",
    heroFallbackImageUrl: "/template-assets/flagship-renovation.jpg",
    storyFallbackImageUrl: "/template-assets/flagship-renovation.jpg",
  });

  const contactSections = pages.flatMap((page) =>
    page.sections.filter((section) => section.isVisible !== false && section.type === "contact")
  );
  assert.equal(contactSections.length, 1);

  const home = pages.find((page) => page.slug === "")!;
  assert.equal(home.sections.some((section) => section.type === "contact"), false);

  const conversionPage = pages.find((page) => page.slug === "quote")!;
  assert.equal(conversionPage.sections.some((section) => section.type === "contact"), true);
});


test("instant preview content is tailored to the selected business category", () => {
  const dental = buildInstantPreviewContent({
    businessTypeId: "dental-clinic",
    businessTypeLabel: "Dental Clinic",
    businessName: "Northside Dental",
    targetCustomer: "patients",
    location: "Kuala Lumpur",
  });
  const renovation = buildInstantPreviewContent({
    businessTypeId: "renovation-contractor",
    businessTypeLabel: "Renovation Contractor",
    businessName: "Northside Projects",
    targetCustomer: "homeowners and property teams",
    location: "Kuala Lumpur",
  });

  assert.equal(dental.family, "clinic");
  assert.equal(renovation.family, "contractor");
  assert.notEqual(dental.headline, renovation.headline);
  assert.ok(dental.serviceDetails.some((service) => /dental|dentistry/i.test(service.title)));
  assert.ok(renovation.serviceDetails.some((service) => /renovation|project/i.test(service.title)));
  assert.equal(dental.faqItems.length, 3);
  assert.ok(dental.faqItems.every((item) => item.answer.includes("Northside Dental")));
});

test("instant preview blueprint produces five pages with illustrative asset provenance", () => {
  const preview = buildInstantPreviewContent({
    businessTypeId: "renovation-contractor",
    businessTypeLabel: "Renovation Contractor",
    businessName: "Northside Projects",
    mainService: "Kitchen renovation",
    targetCustomer: "homeowners and property teams",
    location: "Kuala Lumpur",
  });
  const pages = buildPagesFromBlueprint({
    businessName: "Northside Projects",
    nicheId: "renovation-contractor-v1",
    nicheName: "Renovation Contractor",
    plan: "business",
    maxPages: 5,
    mainService: "Kitchen renovation",
    targetCustomer: "homeowners and property teams",
    location: "Kuala Lumpur",
    ctaPreference: "Request a Quote",
    services: preview.serviceDetails.map((item) => item.title),
    serviceDetails: preview.serviceDetails,
    description: preview.subheadline,
    aboutText: preview.aboutText,
    serviceSectionTitle: preview.serviceSectionTitle,
    serviceSectionDescription: preview.serviceSectionDescription,
    highlightTitle: preview.highlightTitle,
    highlightDescription: preview.highlightDescription,
    highlightItems: preview.highlightItems,
    benefitTitle: preview.benefitTitle,
    benefitItems: preview.benefitItems,
    processTitle: preview.processTitle,
    processDescription: preview.processDescription,
    processItems: preview.processItems,
    faqItems: preview.faqItems,
    generationMode: "brand_led",
    heroImageUrl: "/template-assets/concept-renovation-v2.jpg",
    heroFallbackImageUrl: "/template-assets/concept-renovation-v2.jpg",
    heroImageAlt: "Illustrative renovation image for this website concept.",
    storyImageUrl: "/template-assets/flagship-renovation.jpg",
    storyImageAlt: "Illustrative renovation business setting.",
    storyFallbackImageUrl: "/template-assets/concept-renovation-v2.jpg",
    illustrativeAssets: true,
  });

  assert.equal(pages.length, 5);
  assert.equal(new Set(pages.map((page) => page.slug)).size, 5);
  const home = pages.find((page) => page.slug === "")!;
  const hero = home.sections.find((section) => section.type === "hero")!;
  assert.match(String(hero.content?.imageAlt || ""), /illustrative/i);
  assert.equal(hero.content?.assetSlots?.heroImage?.source, "fallback");
  const serviceSection = home.sections.find((section) => section.type === "services")!;
  assert.equal(serviceSection.content?.title, preview.serviceSectionTitle);
  assert.equal(serviceSection.content?.items?.length, 3);
  assert.equal(serviceSection.content?.items?.[0]?.title, preview.serviceDetails[0].title);
  assert.match(String(serviceSection.content?.items?.[0]?.description || ""), /property details|confirming scope/i);
  assert.equal(new Set(serviceSection.content?.items?.map((item) => item.description)).size, 3);

  const highlights = home.sections.find((section) => section.type === "features")!;
  assert.equal(highlights.content?.title, preview.highlightTitle);
  assert.deepEqual(highlights.content?.items, preview.highlightItems);

  const benefits = home.sections.find((section) => section.type === "benefits")!;
  assert.equal(benefits.content?.title, preview.benefitTitle);
  assert.deepEqual(benefits.content?.items, preview.benefitItems);

  const aboutSection = home.sections.find((section) => section.type === "about")!;
  assert.equal(aboutSection.content?.text, preview.aboutText);
  assert.equal(aboutSection.content?.assetSlots?.storyImage?.source, "fallback");
  assert.match(String(aboutSection.content?.imageAlt || ""), /illustrative/i);

  const processSection = home.sections.filter((section) => section.type === "features").find((section) => section.content?.title === preview.processTitle);
  assert.ok(processSection, "the preview should include a business-specific process section");
  assert.deepEqual(processSection.content?.items, preview.processItems);

  const faqSection = home.sections.find((section) => section.type === "faq")!;
  assert.deepEqual(
    faqSection.content?.items?.map((item) => ({ question: item.question, answer: item.answer })),
    preview.faqItems,
  );
});

test("instant preview profiles provide distinct services, proof-safe copy and customer journeys across industries", () => {
  const cases = [
    { id: "dental-clinic", label: "Dental Clinic", name: "Harbour Dental", service: "Family dental care", audience: "families", location: "Kuala Lumpur", family: "clinic", expected: /clinician|patient|care/i },
    { id: "renovation-contractor", label: "Renovation Contractor", name: "Northside Projects", service: "Kitchen renovation", audience: "homeowners", location: "Petaling Jaya", family: "contractor", expected: /property|project|quotation/i },
    { id: "accounting-firm", label: "Accounting Firm", name: "Clear Ledger", service: "Business accounting", audience: "small businesses", location: "Kuala Lumpur", family: "professional", expected: /scope|engagement|fee/i },
    { id: "restaurant", label: "Restaurant", name: "Seasonal Table", service: "Seasonal dining", audience: "local diners", location: "Bangsar", family: "hospitality", expected: /menu|reservation|visit/i },
    { id: "tuition-centre", label: "Tuition Centre", name: "Bright Path Learning", service: "Small group tuition", audience: "parents and students", location: "Subang Jaya", family: "education", expected: /programme|learner|enrol/i },
  ] as const;

  const profiles = cases.map((item) => buildInstantPreviewContent({
    businessTypeId: item.id,
    businessTypeLabel: item.label,
    businessName: item.name,
    mainService: item.service,
    targetCustomer: item.audience,
    location: item.location,
  }));

  profiles.forEach((profile, index) => {
    const item = cases[index];
    assert.equal(profile.family, item.family);
    assert.equal(profile.serviceDetails.length, 3);
    assert.equal(profile.highlightItems.length, 3);
    assert.equal(profile.benefitItems.length, 3);
    assert.equal(profile.processItems.length, 3);
    assert.equal(profile.faqItems.length, 3);
    assert.equal(new Set(profile.serviceDetails.map((service) => service.description)).size, 3);
    assert.match(profile.aboutText, new RegExp(item.name));
    assert.match(profile.aboutText, item.expected);
    assert.ok(profile.serviceDetails.some((service) => service.title.toLowerCase().includes(item.service.split(" ")[0].toLowerCase())));
    assert.ok(profile.faqItems.every((faq) => faq.question && faq.answer));
    const allCopy = [
      profile.subheadline,
      profile.aboutText,
      profile.serviceSectionTitle,
      profile.serviceSectionDescription,
      ...profile.serviceDetails.flatMap((service) => [service.title, service.description]),
      profile.highlightTitle,
      profile.highlightDescription,
      ...profile.highlightItems.flatMap((entry) => [entry.title, entry.description]),
      profile.benefitTitle,
      ...profile.benefitItems.flatMap((entry) => [entry.title, entry.description]),
      profile.processTitle,
      profile.processDescription,
      ...profile.processItems.flatMap((entry) => [entry.title, entry.description]),
      ...profile.faqItems.flatMap((faq) => [faq.question, faq.answer]),
    ].join(" ");
    assert.doesNotMatch(allCopy, /\{(?:businessName|mainService|targetCustomer|location|service)\}/);
    assert.doesNotMatch(allCopy, /What Makes This Different|Designed for customers|Services Built Around Your Needs/i);
  });

  assert.equal(new Set(profiles.map((profile) => profile.headline)).size, cases.length);
});

test("instant preview blueprint uses its tailored copy instead of generic section defaults", () => {
  const preview = buildInstantPreviewContent({
    businessTypeId: "restaurant",
    businessTypeLabel: "Restaurant",
    businessName: "Seasonal Table",
    mainService: "Seasonal dining",
    targetCustomer: "local diners",
    location: "Bangsar",
  });
  const pages = buildPagesFromBlueprint({
    businessName: "Seasonal Table",
    nicheId: "restaurant-v1",
    nicheName: "Restaurant",
    plan: "business",
    maxPages: 5,
    mainService: "Seasonal dining",
    targetCustomer: "local diners",
    location: "Bangsar",
    services: preview.serviceDetails.map((item) => item.title),
    serviceDetails: preview.serviceDetails,
    description: preview.subheadline,
    aboutText: preview.aboutText,
    serviceSectionTitle: preview.serviceSectionTitle,
    serviceSectionDescription: preview.serviceSectionDescription,
    highlightTitle: preview.highlightTitle,
    highlightDescription: preview.highlightDescription,
    highlightItems: preview.highlightItems,
    benefitTitle: preview.benefitTitle,
    benefitItems: preview.benefitItems,
    processTitle: preview.processTitle,
    processDescription: preview.processDescription,
    processItems: preview.processItems,
    faqItems: preview.faqItems,
    ctaPreference: "Reserve Table",
    generationMode: "brand_led",
  });

  assert.equal(pages.length, 5);
  const home = pages.find((page) => page.slug === "")!;
  assert.equal(home.sections.find((section) => section.type === "services")?.content?.title, preview.serviceSectionTitle);
  assert.equal(home.sections.find((section) => section.type === "about")?.content?.text, preview.aboutText);
  assert.equal(home.sections.find((section) => section.type === "benefits")?.content?.title, preview.benefitTitle);
  assert.equal(home.sections.find((section) => section.type === "faq")?.content?.items?.[0]?.answer, preview.faqItems[0].answer);
});

test("instant preview uses the five-page local concept path and does not persist the quick concept", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/components/PublicMarketingPages.tsx", "utf8");
  const start = source.indexOf("const createQuickConcept = () => {");
  const end = source.indexOf("const saveQuickConcept = async () =>", start);
  assert.ok(start >= 0 && end > start, "quick concept handler should be present");
  const quickConceptHandler = source.slice(start, end);

  assert.match(source, /PREVIEW_GENERATION_VERSION = 19/);
  assert.match(quickConceptHandler, /maxPages:\s*5/);
  assert.match(quickConceptHandler, /illustrativeAssets:\s*true/);
  assert.match(quickConceptHandler, /heroImageUrl:\s*heroImage/);
  assert.match(quickConceptHandler, /storyImageUrl:\s*storyImage/);
  assert.doesNotMatch(quickConceptHandler, /submitPlatformLead|preview-intake|preview-site|sessionStorage/);
});


test("brand-led five-page previews give each subpage its own content and useful section structure", () => {
  const cases = [
    { nicheId: "dental-clinic-v1", nicheName: "Dental Clinic", businessName: "Harbour Dental", mainService: "Family dental care", location: "Kuala Lumpur", targetCustomer: "patients and families" },
    { nicheId: "renovation-contractor-v1", nicheName: "Renovation Contractor", businessName: "Northside Projects", mainService: "Kitchen renovation", location: "Petaling Jaya", targetCustomer: "homeowners" },
    { nicheId: "accounting-firm-v1", nicheName: "Accounting Firm", businessName: "Clear Ledger", mainService: "Business accounting", location: "Kuala Lumpur", targetCustomer: "small businesses" },
    { nicheId: "restaurant-v1", nicheName: "Restaurant", businessName: "Seasonal Table", mainService: "Seasonal dining", location: "Bangsar", targetCustomer: "local diners" },
    { nicheId: "tuition-centre-v1", nicheName: "Tuition Centre", businessName: "Bright Path Learning", mainService: "Small group tuition", location: "Subang Jaya", targetCustomer: "parents and learners" },
  ];
  for (const item of cases) {
    const websitePages = buildPagesFromBlueprint({
      ...item,
      plan: "business",
      maxPages: 5,
      generationMode: "brand_led",
      services: [item.mainService, "Consultation", "Ongoing support"],
      description: `${item.businessName} provides ${item.mainService} for ${item.targetCustomer}.`,
      aboutText: `${item.businessName} focuses on ${item.mainService} and clear communication with ${item.targetCustomer}.`,
      serviceSectionTitle: "Explore the available options",
      serviceSectionDescription: "Compare the services and find the right next step.",
      highlightTitle: "What matters before you decide",
      highlightDescription: "Useful details to help visitors make an informed choice.",
      highlightItems: [{title:"Clear information",description:"Understand the service and what to prepare."},{title:"Relevant guidance",description:"Find details suited to your situation."},{title:"Direct contact",description:"Ask the team to confirm any open questions."}],
      benefitTitle: "A clearer customer journey",
      benefitItems: [{title:"Know your options",description:"Review the available services."},{title:"Understand the process",description:"See what happens next."}],
      processTitle: "From first question to next step",
      processDescription: "A practical path to getting the information you need.",
      processItems: [{title:"Explore",description:"Review the information."},{title:"Ask",description:"Share your requirements."},{title:"Confirm",description:"Agree the next step."}],
      faqItems: [{question:"How do I get started?",answer:"Contact the team with your requirements."},{question:"Can I ask questions first?",answer:"Yes, ask the team to clarify scope and suitability."}],
      ctaPreference: "Request Consultation",
    });
    assert.equal(websitePages.length, 5);
    const servicePage = websitePages.find(page => /^(services?|treatments?|menu|programmes?|programs?|projects?|practice-areas?|solutions|collection|listings|work)$/i.test(page.slug));
    const aboutPage = websitePages.find(page => /^(about|practitioners?|team|our-team)$/i.test(page.slug));
    const contactPage = websitePages.find(page => /^(contact|appointment|quote|book-call|consultation|reservation|admissions?)$/i.test(page.slug));
    const infoPage = websitePages.find(page => page.slug !== "" && page !== servicePage && page !== aboutPage && page !== contactPage);
    const requiredPages = [
      ["services", servicePage],
      ["about", aboutPage],
      ["information", infoPage],
      ["contact", contactPage],
    ] as const;
    for (const [label, page] of requiredPages) {
      assert.ok(page, `${item.businessName} missing ${label} page (actual pages: ${websitePages.map(candidate => candidate.title).join(", ")})`);
      const visibleSections = page.sections.filter(section => section.isVisible !== false);
      assert.ok(
        visibleSections.length >= 5,
        `${item.businessName} ${label} page renders only ${visibleSections.length} visible sections: ${visibleSections.map(section => section.type).join(", ")}`,
      );
      assert.ok(new Set(visibleSections.map(section => section.type)).size >= 4,
        `${item.businessName} ${label} page repeats too much structure: ${visibleSections.map(section => section.type).join(", ")}`);
      assert.ok(page.sections.some(section => section.type === "hero"));
      assert.ok(page.sections.some(section => section.type === "cta" || section.type === "contact" || section.type === "faq"));
    }
    const servicesHero = servicePage!.sections.find(section => section.type === "hero");
    const aboutHero = aboutPage!.sections.find(section => section.type === "hero");
    const infoHero = infoPage!.sections.find(section => section.type === "hero");
    const contactHero = contactPage!.sections.find(section => section.type === "hero");
    assert.match(String(servicesHero?.content.subheadline), /Explore /i);
    assert.match(String(aboutHero?.content.subheadline), /Get to know/);
    assert.match(String(contactHero?.content.subheadline), /Tell .*what you need/);
    assert.notEqual(servicesHero?.content.subheadline, aboutHero?.content.subheadline);
    assert.notEqual(aboutHero?.content.subheadline, infoHero?.content.subheadline);
    assert.notEqual(infoHero?.content.subheadline, contactHero?.content.subheadline);
  }
});
