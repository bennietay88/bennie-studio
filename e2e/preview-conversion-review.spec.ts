import { expect, test } from "@playwright/test";

test("saved-preview order page explains onboarding, approval and USD conversion", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("bt_preview_intent", JSON.stringify({
      previewId: "preview_e2e_currency_disclosure",
      leadId: "test-lead-id",
      email: "buyer@example.com",
      businessName: "Sample Dental",
      previewProfile: { businessName: "Sample Dental" },
    }));
  });
  await page.route("**/api/public/pricing?market=INTL", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ products: [] }) });
  });
  await page.goto("/preview-order", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Turn the Sample Dental direction into the real site/i })).toBeVisible();
  await expect(page.getByText(/After Stripe confirms payment, activate your account using the same email address/i)).toBeVisible();
  await expect(page.getByText(/Nothing is published until you review and approve it/i)).toBeVisible();
  await expect(page.getByText(/Checkout is charged in USD/i)).toBeVisible();
});

test("free-preview visitor can explore locally without entering an email or submitting a lead", async ({ page }) => {
  const postRequests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/(?:public\/(?:platform-leads|preview-intake|preview-site)|platform-leads)/.test(new URL(request.url()).pathname)) {
      postRequests.push(request.url());
    }
  });
  await page.goto("/generate-preview", { waitUntil: "domcontentloaded" });
  const journey = page.getByRole("list", { name: "Website preview process" });
  await expect(journey).toBeVisible();
  await expect(journey).toContainText("No email or payment is needed to explore");
  await page.getByRole("button", { name: /I need a website from scratch/i }).click();
  await page.locator("#preview-business-type").selectOption("dental-clinic");
  await expect(page.locator("#preview-service")).not.toHaveAttribute("required");
  await expect(page.locator("#preview-location")).not.toHaveAttribute("required");
  await page.locator("#preview-business").fill("Sample Dental");
  await page.getByRole("button", { name: /Show instant concept/i }).click();

  const preview = page.locator("#generated-preview");
  const renderedSite = preview.frameLocator('iframe[title="Responsive website preview"]');
  await expect(preview).toBeVisible();
  await expect(page.getByText(/Unsaved concept · suggested copy and imagery/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Personalise colours and design/i })).toHaveCount(0);
  await expect(page.getByText(/5-page website concept/)).toBeVisible();
  expect(postRequests).toEqual([]);
  await expect(page.locator("#preview-email")).toHaveValue("");
  await expect(page.locator("#generated-preview")).toContainText("Sample Dental");
  await expect(page.getByRole("button", { name: /Save website & choose a plan/i })).toBeVisible();
  await expect(page.getByText(/Add your email only if you want to save it and continue to plan selection/i)).toBeVisible();
  await expect(page.getByLabel(/Email address \(only needed to save\)/i)).toBeVisible();
  const saveButton = page.getByRole("button", { name: /Save website & choose a plan/i });
  await expect(saveButton).toBeDisabled();
  await expect(preview.locator('[aria-label="Compare website concepts"]').getByRole("button")).toHaveCount(3);
  await page.locator("#preview-save-email").fill("visitor@example.com");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Sample Dental");
  if (await page.locator('[aria-label="Human verification"]').count() === 0) {
    await expect(saveButton).toBeEnabled();
    await page.route("**/api/platform-leads", async (route) => {
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ success: true, leadId: "9f31f6e4-7b65-4d72-9a13-35e18f6d5c20" }) });
    });
    await page.route("**/api/public/preview-site", async (route) => {
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ success: true, websiteId: "website-test", businessId: "business-test", shareUrl: "https://app.bennietay.com/p/preview-test" }) });
    });
    await saveButton.click();
    await expect(page.getByRole("button", { name: /Review plan & payment/i })).toBeVisible();
  } else {
    await expect(saveButton).toBeDisabled();
  }
  await expect(preview.getByRole("region", { name: "Premium hero composition options" })).toHaveCount(0);
  await expect(preview.getByRole("region", { name: "Four premium design capabilities" })).toHaveCount(0);
  await expect(renderedSite.locator("[data-pack-hero]")).toBeVisible();
  await expect(renderedSite.locator("[data-pack-hero] [data-pack-cta]")).toContainText("Book an Appointment");
  await expect(renderedSite.locator("[data-pack-hero] [data-pack-cta]")).toHaveCSS("white-space", "nowrap");
});

test("five-page instant previews render tailored content for different business categories without creating leads", async ({ page }) => {
  test.setTimeout(60_000);
  const cases = [
    { id: "dental-clinic", name: "Harbour Dental", service: "Family dental care", location: "Kuala Lumpur", sections: ["Care and treatment options", "What patients need to know", "A more informed care journey", "Before your appointment"] },
    { id: "renovation-contractor", name: "Northside Projects", service: "Kitchen renovation", location: "Petaling Jaya", sections: ["Project and renovation services", "A clearer project journey", "Plan the work before it begins", "From project idea to quotation"] },
    { id: "accounting-firm", name: "Clear Ledger", service: "Business accounting", location: "Kuala Lumpur", sections: ["Advisory and professional services", "What clients need to know", "A clear, informed client journey", "From first conversation to engagement"] },
    { id: "restaurant", name: "Seasonal Table", service: "Seasonal dining", location: "Bangsar", sections: ["Dining and occasion options", "Plan a visit that fits", "A thoughtful visit, from planning to table", "Plan your visit"] },
    { id: "tuition-centre", name: "Bright Path Learning", service: "Small group tuition", location: "Subang Jaya", sections: ["Learning programmes", "A clearer path to learning", "Support for the next learning step", "From enquiry to enrolment"] },
  ];
  const leadPosts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/(?:public\/(?:platform-leads|preview-intake|preview-site)|platform-leads)/.test(new URL(request.url()).pathname)) {
      leadPosts.push(request.url());
    }
  });

  for (const item of cases) {
    await page.goto("/generate-preview", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /I need a website from scratch/i }).click();
    await page.locator("#preview-business-type").selectOption(item.id);
    await page.locator("#preview-business").fill(item.name);
    await page.locator("#preview-service").fill(item.service);
    await page.locator("#preview-location").fill(item.location);
    await page.getByRole("button", { name: /Show instant concept/i }).click();

    const preview = page.locator("#generated-preview");
    const renderedSite = preview.frameLocator('iframe[title="Responsive website preview"]');
    await expect(preview).toBeVisible({ timeout: 20000 });
    await expect(preview).toContainText("5-page website concept", { timeout: 20000 });
    // A proper studio preview must have a composed homepage, not just a hero
    // and three generic cards, and must offer genuinely different directions.
    await expect.poll(() => renderedSite.locator("main section").count()).toBeGreaterThanOrEqual(7);
    await expect(preview.locator('[aria-label="Compare website concepts"]').getByRole("button")).toHaveCount(3);
    await expect(renderedSite.locator("[data-pack-hero]")).toBeVisible();
    await expect(renderedSite.locator("[data-pack-hero] .bt-pack-visual img").first()).toBeVisible();
    await expect(renderedSite.locator("body")).toContainText(item.name);
    for (const sectionTitle of item.sections) {
      await expect(renderedSite.locator("body")).toContainText(sectionTitle);
    }
    await expect(renderedSite.locator("body")).toContainText(item.service);
    await expect(renderedSite.locator("body")).toContainText(item.location);
    if (item.id === "tuition-centre") {
      const hero = renderedSite.locator("[data-pack-hero]").first();
      const heroAction = hero.locator("[data-pack-cta]");
      await expect(heroAction).toContainText("Enquire About Programmes");
      await expect(heroAction).toHaveCSS("white-space", "nowrap");
      await expect(hero.locator(".bt-pack-visual img")).toHaveAttribute("src", /concept-education-v2\.jpg/);
    }
    await expect(preview.locator(".bt-static-preview")).not.toContainText(/Services Built Around Your Needs|What Makes This Different|Designed for customers/i);
    await expect(page.locator("#preview-email")).toHaveValue("");
    await expect(page.getByText(/Unsaved concept · suggested copy and imagery · no email collected/)).toBeVisible();
  }

  expect(leadPosts).toEqual([]);
});

test("mobile conversion paths have no horizontal overflow and remain usable", async ({ page }) => {
  for (const width of [320, 375, 390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of ["/", "/services", "/pricing", "/case-studies", "/generate-preview"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `horizontal scroll on ${route} at ${width}px`).toBeLessThanOrEqual(2);
    }
  }
});

test("public site distinguishes studio examples from commissioned client work", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // The desktop navigation collapses into an accessible dialog on mobile.
  const mobileToggle = page.getByRole("button", { name: "Open navigation menu" });
  if ((page.viewportSize()?.width ?? 1440) < 1280) {
    await expect(mobileToggle).toBeVisible();
    await mobileToggle.click();
    await expect(page.getByRole("dialog", { name: "Navigation menu" }).getByRole("link", { name: /^Portfolio$/i })).toBeVisible();
    await page.getByRole("button", { name: "Close navigation menu" }).click();
  } else {
    await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: /^Portfolio$/i })).toBeVisible();
  }
  await expect(page.getByText(/not commissioned client projects or measured client outcomes/i)).toBeVisible();
});

test("homepage does not display the newsletter signup while free preview remains available", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".c26-footer-newsletter")).toHaveCount(0);
  await expect(page.getByRole("form", { name: "Website tips email signup" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Get my free website preview/i }).first()).toBeVisible();
});

test("pricing shows four plans, comparison and USD billing", async ({ page }) => {
  await page.goto("/pricing", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".s28-pricing-hero a[href='#plans']")).toBeVisible();
  await expect(page.locator("article[data-plan-slug]")).toHaveCount(4);
  await expect(page.getByText(/All published prices and new checkout charges are in US dollars/)).toBeVisible();
  await expect(page.locator(".s28-compare")).toBeVisible();
});

test("pricing visitors can request the checklist without purchasing a plan", async ({ page }) => {
  const requestBodies: Array<Record<string, unknown>> = [];
  await page.route("**/api/platform-leads", async (route) => {
    requestBodies.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ success: true, leadId: "test-opt-in" }) });
  });
  await page.goto("/pricing", { waitUntil: "domcontentloaded" });
  const details = page.locator(".s31-pricing-optin-details");
  await expect(details).toHaveCount(1);
  await expect(details).not.toHaveAttribute("open");
  await details.locator("summary").click();
  const form = page.getByRole("form", { name: "Website tips email signup" });
  await expect(form.getByRole("checkbox")).not.toBeChecked();
  await form.getByRole("button", { name: /Send me the checklist/i }).click();
  expect(requestBodies).toHaveLength(0);
  await form.getByLabel("Email address").fill("buyer@example.com");
  await form.getByLabel("Country").selectOption("MY");
  await form.getByLabel("Subscribing as").selectOption("business");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: /Send me the checklist/i }).click();
  // On success the form is replaced by its confirmation panel.
  await expect(page.getByRole("region", { name: "Free website improvement tips" }).getByRole("status")).toContainText("Subscription recorded");
  expect(requestBodies).toHaveLength(1);
  expect(requestBodies[0]).toMatchObject({
    email: "buyer@example.com",
    country: "MY",
    recipientType: "business",
    leadType: "newsletter_opt_in",
    marketingConsent: true,
    sourcePage: "/pricing",
  });
});


test("instant preview device, expand and design controls respond to clicks", async ({ page }) => {
  await page.goto("/generate-preview", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /I need a website from scratch/i }).click();
  await page.locator("#preview-business-type").selectOption("dental-clinic");
  await page.locator("#preview-business").fill("Harbour Dental");
  await page.locator("#preview-service").fill("Family dental care");
  await page.locator("#preview-location").fill("Kuala Lumpur");
  await page.getByRole("button", { name: /Show instant concept/i }).click();

  const preview = page.locator("#generated-preview");
  const frame = preview.locator(".bt-static-preview");
  const responsiveFrame = preview.locator('iframe[title="Responsive website preview"]');
  const renderedSite = preview.frameLocator('iframe[title="Responsive website preview"]');
  await expect(frame).toBeVisible();
  await expect(responsiveFrame).toBeVisible();
  await expect.poll(() => responsiveFrame.evaluate((element: HTMLIFrameElement) => element.contentWindow?.innerWidth || 0)).toBeGreaterThan(0);
  await expect(preview.getByRole("button", { name: "Preview at desktop size" })).toHaveAttribute("aria-pressed", "true");
  await expect(frame).toHaveAttribute("data-preview-device", "desktop");
  await expect(frame).toHaveClass(/max-w-full/);
  const heroShell = renderedSite.locator("[data-pack-hero] .bt-pack-shell").first();
  await expect(heroShell).toHaveCSS("display", "grid");
  // The pack uses a CSS container query on the renderer, not the iframe's
  // browsing-context width. In a phone browser, a "desktop" preset can still
  // have a phone-width renderer, so derive the expected columns from the
  // actual container whose size drives the layout.
  const actualRendererWidth = await renderedSite.locator(".bt-website-renderer").evaluate((element) => element.getBoundingClientRect().width);
  const expectedHeroColumns = actualRendererWidth > 760 ? 2 : 1;
  await expect.poll(() => heroShell.evaluate((element) => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length)).toBe(expectedHeroColumns);

  await preview.getByRole("button", { name: "Preview at tablet size" }).click();
  await expect(frame).toHaveAttribute("data-preview-device", "tablet");
  await expect(preview.getByRole("button", { name: "Preview at tablet size" })).toHaveAttribute("aria-pressed", "true");
  expect(await frame.getAttribute("class")).toContain("max-w-[820px]");
  // max-width transitions take 300ms; wait for the tablet viewport to settle
  // before asserting its final size rather than sampling mid-transition.
  await expect.poll(() => frame.evaluate(element => element.getBoundingClientRect().width), { timeout: 3000 }).toBeLessThanOrEqual(820);
  await expect.poll(() => responsiveFrame.evaluate((element: HTMLIFrameElement) => element.contentWindow?.innerWidth || 0), { timeout: 3000 }).toBeLessThanOrEqual(820);
  const tabletPreviewWidth = await responsiveFrame.evaluate((element: HTMLIFrameElement) => element.contentWindow?.innerWidth || 0);
  const tabletExpectedColumns = tabletPreviewWidth > 760 ? 2 : 1;
  await expect.poll(() => heroShell.evaluate((element) => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length)).toBe(tabletExpectedColumns);

  await preview.getByRole("button", { name: "Preview at mobile size" }).click();
  await expect(frame).toHaveAttribute("data-preview-device", "mobile");
  await expect(preview.getByRole("button", { name: "Preview at mobile size" })).toHaveAttribute("aria-pressed", "true");
  expect(await frame.getAttribute("class")).toContain("max-w-[390px]");
  const mobileWidth = await frame.evaluate(element => element.getBoundingClientRect().width);
  expect(mobileWidth).toBeLessThanOrEqual(390);
  await expect.poll(() => responsiveFrame.evaluate((element: HTMLIFrameElement) => element.contentWindow?.innerWidth || 0)).toBeLessThanOrEqual(390);
  await expect.poll(() => heroShell.evaluate((element) => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length)).toBe(1);

  await preview.getByRole("button", { name: "Expand website preview" }).click();
  await expect(frame).toHaveAttribute("data-preview-expanded", "true");
  await preview.getByRole("button", { name: "Compact website preview" }).click();
  await expect(frame).toHaveAttribute("data-preview-expanded", "false");

  const designChoices = preview.locator('[aria-label="Compare website concepts"]').getByRole("button");
  const count = await designChoices.count();
  expect(count).toBeGreaterThan(1);
  const second = designChoices.nth(1);
  await second.click();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(frame).toBeVisible();
  await expect(preview.getByRole("region", { name: "Premium hero composition options" })).toHaveCount(0);
  await expect(preview.getByRole("region", { name: "Four premium design capabilities" })).toHaveCount(0);
  await expect(renderedSite.locator(".bt-website-renderer")).toHaveAttribute("data-design-pack-version", "1.1.0");
  await expect(renderedSite.locator("[data-pack-hero]").first()).toBeVisible();
  await expect(renderedSite.locator("[data-pack-hero] [data-pack-cta]").first()).toHaveCSS("white-space", "nowrap");
});

test("saving an instant concept retries the same preview and lead after a website-write failure", async ({ page }) => {
  await page.goto("/generate-preview", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /I need a website from scratch/i }).click();
  await page.locator("#preview-business-type").selectOption("dental-clinic");
  await page.locator("#preview-business").fill("Sample Dental Retry");
  await page.getByRole("button", { name: /Show instant concept/i }).click();

  const preview = page.locator("#generated-preview");
  await expect(preview).toBeVisible();
  await preview.locator("#preview-save-email").fill("retry@example.com");
  test.skip(await preview.locator('[aria-label="Human verification"]').count() > 0, "This test uses the non-Turnstile preview fixture.");

  const leads: Array<{ previewId: string; email: string }> = [];
  const siteWrites: Array<{ previewId: string; leadId: string }> = [];
  let publishAttempt = 0;
  await page.route("**/api/platform-leads", async (route) => {
    const body = route.request().postDataJSON();
    leads.push({ previewId: body.previewId, email: body.email });
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ success: true, leadId: "9f31f6e4-7b65-4d72-9a13-35e18f6d5c20" }),
    });
  });
  await page.route("**/api/public/preview-site", async (route) => {
    const body = route.request().postDataJSON();
    siteWrites.push({ previewId: body.previewId, leadId: body.leadId });
    publishAttempt += 1;
    if (publishAttempt === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Preview persistence temporarily unavailable" }),
      });
      return;
    }
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        websiteId: "website-retry-test",
        businessId: "business-retry-test",
        shareUrl: "https://app.bennietay.com/p/preview-retry-test",
      }),
    });
  });

  const save = preview.getByRole("button", { name: /Save website & choose a plan/i });
  await save.click();
  await expect(preview.getByRole("alert")).toContainText("Your enquiry is retained");
  await expect(save).toBeEnabled();

  await save.click();
  await expect(page.getByRole("button", { name: /Review plan & payment/i })).toBeVisible();
  expect(leads).toHaveLength(1);
  expect(siteWrites).toHaveLength(2);
  expect(siteWrites[0].previewId).toBe(leads[0].previewId);
  expect(siteWrites[1].previewId).toBe(leads[0].previewId);
  expect(siteWrites[0].leadId).toBe(siteWrites[1].leadId);
  expect(siteWrites[0].leadId).toBe("9f31f6e4-7b65-4d72-9a13-35e18f6d5c20");
  await expect(page.getByRole("list", { name: "Website preview process" })).toContainText("Link saved");
});

test("shared preview conversion CTAs are tracked in the project summary and mobile sticky bar", async ({ page }) => {
  const token = "s_12345678901234567890";
  const routeBase = "**/api/public/prospect-preview/" + token;
  const events: Array<{ eventType?: string }> = [];
  const website = {
    id: "preview-e2e",
    businessId: "preview-business",
    status: "draft",
    updatedAt: Date.now(),
    theme: { primaryColor: "#17345b", secondaryColor: "#ffffff", fontFamily: "Inter, sans-serif" },
    seo: { title: "Sample Dental", description: "Preview", keywords: [] },
    pages: [{
      id: "home",
      title: "Home",
      slug: "",
      sections: [{
        id: "hero",
        type: "hero",
        isVisible: true,
        settings: { variant: "editorial_split" },
        content: { headline: "A clearer patient journey", ctaText: "Request an appointment" },
      }],
    }],
  };
  const expiresAt = "2030-01-02T00:00:00.000Z";
  const payload = {
    preview: {
      previewId: token,
      businessName: "Sample Dental",
      headline: "A clearer patient journey",
      opportunitySummary: "Make treatment information easier to find.",
      proposedStructure: ["Home", "Treatments", "About", "Contact"],
      proofSignals: ["Practitioner details to be confirmed"],
      primaryConversionPath: "Make appointment requests clear.",
      recommendedProduct: {
        slug: "website-growth",
        label: "Website Growth",
        reason: "For businesses improving lead generation.",
        salesMotion: "self_serve",
      },
      expiresAt,
      website,
    },
  };
  await page.route(routeBase, async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  await page.route(routeBase + "/viewed", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, expiresAt }) });
  });
  await page.route(routeBase + "/events", async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/p/" + token, { waitUntil: "domcontentloaded" });
  const summary = page.locator('section[data-preview-end="summary"]');
  await summary.getByRole("link", { name: /See plan and price/i }).click();
  await expect.poll(() => events.map((event) => event.eventType)).toContain("pricing_clicked");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/p/" + token, { waitUntil: "domcontentloaded" });
  const sticky = page.locator("main.prospect-presentation .fixed.inset-x-0.bottom-0");
  await expect(sticky).toBeVisible();
  await sticky.getByRole("link", { name: /See plan and price/i }).click();
  await expect.poll(() => events.filter((event) => event.eventType === "pricing_clicked")).toHaveLength(2);
});
