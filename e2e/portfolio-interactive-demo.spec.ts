import { expect, test } from "@playwright/test";

async function mockDemoServices(page: import("@playwright/test").Page) {
  await page.route("**/api/public/portfolio-cms/site", route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ site: null }) }),
  );
  await page.route("**/api/platform-events", route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) }),
  );
}

test.beforeEach(async ({ page }) => {
  await mockDemoServices(page);
  // A public cookie-preferences dialog overlays the viewport until a choice is
  // saved. These demo tests exercise the site journeys, not consent UI.
  await page.addInitScript(() => {
    localStorage.setItem("bt_sales_cookie_consent", JSON.stringify({
      necessary: true, functional: false, analytics: false, marketing: false,
      timestamp: new Date().toISOString(), version: "uk-sales-consent-v1",
    }));
  });
  await page.setViewportSize({ width: 1440, height: 960 });
});

test("Form & Field has project browsing, detail panels, approach and a local enquiry preview", async ({ page }) => {
  await page.goto("/portfolio/demo/form-and-field-architecture", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Where form meets living." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Spaces shaped around everyday life." })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "Selected projects." })).toBeVisible();
  await page.getByRole("button", { name: "Interiors", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A kitchen for everyday life" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A house around a courtyard" })).toHaveCount(0);
  await page.getByRole("button", { name: "Explore this direction" }).click();
  await expect(page.getByRole("region", { name: "A kitchen for everyday life details" })).toBeVisible();

  await nav.getByRole("button", { name: "Approach" }).click();
  await expect(page.getByRole("heading", { name: "Good decisions start with a good brief." })).toBeVisible();
  await page.getByRole("button", { name: /Explore the possibilities/ }).click();
  await expect(page.getByRole("button", { name: /Explore the possibilities/ })).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("button", { name: "Start a project", exact: true }).click();
  await page.getByLabel("What are you planning?").selectOption("A renovation");
  await page.getByLabel("Where are you in the process?").selectOption("Ready to discuss a brief");
  await page.getByRole("button", { name: /Preview project enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("A renovation");
  await expect(page.getByRole("status")).toContainText("Nothing has been submitted");
});

test("Solace has selectable care pathways, first-visit FAQs and an appointment enquiry preview", async ({ page }) => {
  await page.goto("/portfolio/demo/solace-physiotherapy", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Move better. Feel more yourself." })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Care" }).click();
  await expect(page.getByRole("heading", { name: "Explore care pathways." })).toBeVisible();
  await page.getByRole("button", { name: "Sports recovery" }).click();
  await expect(page.getByRole("heading", { name: "Sports recovery" })).toBeVisible();
  await expect(page.getByText(/A qualified practitioner can discuss/)).toBeVisible();

  await nav.getByRole("button", { name: "First visit" }).click();
  await expect(page.getByRole("heading", { name: "Know what to expect." })).toBeVisible();
  const faq = page.getByRole("button", { name: /What happens at the first appointment/ });
  await expect(faq).toHaveAttribute("aria-expanded", "false");
  await faq.click();
  await expect(faq).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("button", { name: /Plan a first visit/ }).click();
  await page.getByLabel("What would you like to discuss?").selectOption("Sports recovery");
  await page.getByRole("button", { name: /Preview appointment enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("Sports recovery");
  await expect(page.getByRole("status")).toContainText("Nothing has been submitted");
});

test("Arcana has filterable work, expanded capability detail and a project brief preview", async ({ page }) => {
  await page.goto("/portfolio/demo/arcana-creative-agency", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Make a little noise. Mean every word." })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Work" }).click();
  await expect(page.getByRole("heading", { name: "Selected work." })).toBeVisible();
  await page.getByRole("button", { name: "Digital", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Vaultcloud / Product site" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bloom & Root / Identity" })).toHaveCount(0);

  await nav.getByRole("button", { name: "Capabilities" }).click();
  await expect(page.getByRole("heading", { name: "From the first idea to the final experience." })).toBeVisible();
  const digitalIdentity = page.getByRole("button", { name: /Digital identity/ });
  await expect(digitalIdentity).toHaveAttribute("aria-expanded", "false");
  await digitalIdentity.click();
  await expect(digitalIdentity).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("heading", { name: "Vaultcloud / Product site" })).toBeVisible();

  await page.getByRole("button", { name: "Start a project", exact: true }).click();
  await page.getByLabel("What do you need help with?").selectOption("Digital experience");
  await page.getByRole("button", { name: /Preview project enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("Digital experience");
  await expect(page.getByRole("status")).toContainText("Nothing has been submitted");
});

test("Kinfolk has searchable listings, saved homes, property details and a viewing-request preview", async ({ page }) => {
  await page.goto("/portfolio/demo/kinfolk-property-group", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Find where life feels right." })).toBeVisible();
  await page.getByRole("navigation", { name: "Website navigation" }).getByRole("button", { name: "Find a home" }).click();
  await expect(page.locator("article")).toHaveCount(6);

  await page.getByLabel("Property type").selectOption("Apartment");
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByPlaceholder("Name, type or area").fill("Riverside");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Riverside Apartment" })).toBeVisible();
  await page.getByRole("article").getByRole("button", { name: "Save Riverside Apartment" }).click();
  await page.getByRole("article").getByRole("button", { name: "View property" }).click();
  await expect(page.getByRole("heading", { name: "Riverside Apartment" })).toBeVisible();
  await page.getByRole("complementary").getByRole("button", { name: "Arrange a viewing" }).click();
  await page.getByLabel("Preferred time").selectOption("Weekday evening");
  await page.getByRole("button", { name: /Preview viewing request/ }).click();
  await expect(page.getByRole("status")).toContainText("Viewing preview ready");
  await expect(page.getByRole("status")).toContainText("Weekday evening");
  await expect(page.getByRole("status")).toContainText("Nothing has been sent");
});


test("Willow House gives guests room comparison, stay inspiration and a stay enquiry", async ({ page }) => {
  await page.goto("/portfolio/demo/the-willow-house", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Stay for the feeling." })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Rooms" }).click();
  await expect(page.getByRole("heading", { name: "Find the room that feels right." })).toBeVisible();
  await page.getByRole("button", { name: /Garden suite/ }).click();
  await expect(page.getByRole("heading", { name: "Garden suite" }).last()).toBeVisible();
  await page.getByRole("button", { name: /Preview a stay enquiry/ }).click();
  await page.getByLabel("Length of stay").selectOption("3–4 nights");
  await page.getByRole("button", { name: /Preview stay enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("3–4 nights");
});

test("Forge explains B2B capability, project examples and scope-led enquiry", async ({ page }) => {
  await page.goto("/portfolio/demo/forge-industrial-solutions", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Built to perform under pressure." })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Capabilities" }).click();
  await expect(page.getByRole("heading", { name: "Understand what the work involves." })).toBeVisible();
  await page.getByRole("button", { name: /Project delivery/ }).click();
  await expect(page.getByRole("heading", { name: "Project delivery" })).toBeVisible();
  await page.getByRole("button", { name: /Discuss this scope/ }).click();
  await page.getByLabel("Project stage").selectOption("Preparing procurement");
  await page.getByRole("button", { name: /Preview project brief/ }).click();
  await expect(page.getByRole("status")).toContainText("Preparing procurement");
});

test("Peak makes programme comparison and a first-session preview interactive", async ({ page }) => {
  await page.goto("/portfolio/demo/peak-performance-studio", { waitUntil: "domcontentloaded" });
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Programmes" }).click();
  await expect(page.getByRole("heading", { name: "Choose a way to get moving." })).toBeVisible();
  await page.getByRole("button", { name: /Small-group training/ }).click();
  await expect(page.getByRole("heading", { name: "Small-group training" }).last()).toBeVisible();
  await page.getByRole("button", { name: /Preview an introduction/ }).click();
  await page.getByLabel("What would you like to focus on?").selectOption("Improve movement confidence");
  await page.getByRole("button", { name: /Preview first-visit plan/ }).click();
  await expect(page.getByRole("status")).toContainText("Improve movement confidence");
});

test("Vaultcloud lets prospects explore product modules and a tailored demo request", async ({ page }) => {
  await page.goto("/portfolio/demo/vaultcloud-saas", { waitUntil: "domcontentloaded" });
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Platform" }).click();
  await expect(page.getByRole("heading", { name: "A product tour, not another feature list." })).toBeVisible();
  await page.getByRole("button", { name: "Automations", exact: true }).last().click();
  await expect(page.getByText("Automation activity")).toBeVisible();
  await page.getByRole("button", { name: /Request a demo/ }).click();
  await page.getByLabel("Team size").selectOption("21–50 people");
  await page.getByRole("button", { name: /Preview product-tour request/ }).click();
  await expect(page.getByRole("status")).toContainText("21–50 people");
});

test("Copperline provides service guidance, workshop details and a service request preview", async ({ page }) => {
  await page.goto("/portfolio/demo/copperline-automotive", { waitUntil: "domcontentloaded" });
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Choose the right service path." })).toBeVisible();
  await page.getByRole("button", { name: "Vehicle inspection" }).click();
  await expect(page.getByRole("heading", { name: "Vehicle inspection" })).toBeVisible();
  await page.getByRole("button", { name: /Preview service enquiry/ }).click();
  await page.getByLabel("Preferred timing").selectOption("This month");
  await page.getByRole("button", { name: /Preview service request/ }).click();
  await expect(page.getByRole("status")).toContainText("This month");
});

test("Little Makers gives parents age filters, a guide and a trial preview", async ({ page }) => {
  await page.goto("/portfolio/demo/little-makers-lab", { waitUntil: "domcontentloaded" });
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Workshops" }).click();
  await expect(page.getByRole("heading", { name: "Find a workshop that fits." })).toBeVisible();
  await page.getByLabel("Age group").selectOption("Ages 9–12");
  await expect(page.getByRole("heading", { name: "Design thinking" })).toBeVisible();
  await nav.getByRole("button", { name: "Parent guide" }).click();
  const faq = page.getByRole("button", { name: /What happens in a session/ });
  await faq.click();
  await expect(faq).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: /Try a workshop/ }).click();
  await page.getByLabel("Workshop").selectOption("Design thinking");
  await page.getByLabel("Age range").selectOption("Ages 9–12");
  await page.getByRole("button", { name: /Preview trial class/ }).click();
  await expect(page.getByRole("status")).toContainText("Design thinking");
});

test("Terra showcases filtered landscape stories and a brief-led project enquiry", async ({ page }) => {
  await page.goto("/portfolio/demo/terra-landscape-works", { waitUntil: "domcontentloaded" });
  const nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects shaped by place." })).toBeVisible();
  await page.getByRole("button", { name: "Planting", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A softer arrival" })).toBeVisible();
  await nav.getByRole("button", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Build a space around the way you live." })).toBeVisible();
  await page.getByRole("button", { name: /Discuss an outdoor space/ }).click();
  await page.getByLabel("What kind of space?").selectOption("Commercial landscape");
  await page.getByRole("button", { name: /Preview landscape brief/ }).click();
  await expect(page.getByRole("status")).toContainText("Commercial landscape");
});

test("Ledgerline, Aurelia and Harbor have distinct professional-service journeys", async ({ page }) => {
  await page.goto("/portfolio/demo/ledgerline-advisory", { waitUntil: "domcontentloaded" });
  let nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Support for the decisions behind the numbers." })).toBeVisible();
  await page.getByRole("button", { name: "Business advisory" }).click();
  await expect(page.getByRole("heading", { name: "Business advisory" })).toBeVisible();
  await page.getByRole("button", { name: /Discuss your business/ }).click();
  await page.getByLabel("Business stage").selectOption("Growing business");
  await page.getByRole("button", { name: /Preview enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("Growing business");

  await page.goto("/portfolio/demo/aurelia-skin-studio", { waitUntil: "domcontentloaded" });
  nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Treatments" }).click();
  await expect(page.getByRole("heading", { name: "Explore the experience before deciding." })).toBeVisible();
  await page.getByRole("button", { name: "Facial treatments" }).click();
  await page.getByRole("button", { name: "Care guide" }).click();
  const skinFaq = page.getByRole("button", { name: /What happens during a consultation/ });
  await skinFaq.click();
  await expect(skinFaq).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: /Consultation/ }).last().click();
  await page.getByLabel("What would you like to discuss?").selectOption("Treatment options");
  await page.getByRole("button", { name: /Preview consultation request/ }).click();
  await expect(page.getByRole("status")).toContainText("Treatment options");

  await page.goto("/portfolio/demo/harbor-law-partners", { waitUntil: "domcontentloaded" });
  nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Practice areas" }).click();
  await expect(page.getByRole("heading", { name: "Find the expertise relevant to your matter." })).toBeVisible();
  await page.getByRole("button", { name: "Dispute resolution" }).click();
  await page.getByRole("button", { name: "How we work" }).click();
  const legalFaq = page.getByRole("button", { name: /What should I prepare/ });
  await legalFaq.click();
  await expect(legalFaq).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: /Initial enquiry/ }).last().click();
  await page.getByLabel("Where are you in the process?").selectOption("Seeking ongoing support");
  await page.getByRole("button", { name: /Preview initial enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("Seeking ongoing support");
});

test("the shared demo navigation has a simple mobile menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/portfolio/demo/the-willow-house", { waitUntil: "domcontentloaded" });
  const menu = page.getByRole("button", { name: "Open navigation" });
  await expect(menu).toBeVisible();
  await menu.click();
  const mobileNav = page.getByRole("navigation", { name: "Mobile website navigation" });
  await mobileNav.getByRole("button", { name: "Rooms" }).click();
  await expect(page.getByRole("heading", { name: "Find the room that feels right." })).toBeVisible();
});


test("Citrine, Northstar and Bloom share the improved top bar while keeping their own journeys", async ({ page }) => {
  await page.goto("/portfolio/demo/citrine-neighbourhood-cafe", { waitUntil: "domcontentloaded" });
  let nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("heading", { name: "The menu." })).toBeVisible();
  await page.getByRole("button", { name: /Visit & reserve/ }).click();
  await expect(page.getByRole("heading", { name: "Make time for a table." })).toBeVisible();
  await page.getByLabel("Party size").selectOption("4");
  await page.getByRole("button", { name: /Preview reservation/ }).click();
  await expect(page.getByRole("status")).toContainText("Table for 4");

  await page.goto("/portfolio/demo/northstar-learning-academy", { waitUntil: "domcontentloaded" });
  nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Programmes" }).click();
  await expect(page.getByRole("heading", { name: "Explore programmes." })).toBeVisible();
  await page.getByRole("button", { name: /Trial class/ }).click();
  await expect(page.getByRole("heading", { name: "Try a class." })).toBeVisible();
  await page.getByLabel("Programme").selectOption({ label: "Foundations" });
  await page.getByRole("button", { name: /Preview trial request/ }).click();
  await expect(page.getByRole("status")).toContainText("Foundations");

  await page.goto("/portfolio/demo/bloom-and-root-florist", { waitUntil: "domcontentloaded" });
  nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Shop flowers" }).click();
  await expect(page.getByRole("heading", { name: "The collection." })).toBeVisible();
  await page.getByRole("button", { name: "Add Morning Light to bag" }).click();
  await page.getByRole("button", { name: /Bag \(1\)/ }).click();
  await expect(page.getByRole("heading", { name: "Your bag." })).toBeVisible();
});


test("every demo leads to a real Bennie Studio project enquiry route", async ({ page }) => {
  await page.goto("/portfolio/demo/vaultcloud-saas", { waitUntil: "domcontentloaded" });
  const conversion = page.getByTestId("studio-conversion");
  await expect(conversion).toBeVisible();
  await expect(conversion.getByRole("heading", { name: "Want a site like this?" })).toBeVisible();
  await conversion.getByRole("link", { name: /Talk to us/ }).click();
  await expect(page).toHaveURL(/\/contact$/);
});


test("the three consultation-funnel concepts retain their custom page journeys", async ({ page }) => {
  await page.goto("/portfolio/demo/renovation-consultation-funnel", { waitUntil: "domcontentloaded" });
  let nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Our studio services" })).toBeVisible();
  await nav.getByRole("button", { name: "Project gallery" }).click();
  await expect(page.getByRole("heading", { name: "Spaces, considered." })).toBeVisible();
  await page.getByRole("button", { name: "Start a project", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your next space begins here." })).toBeVisible();

  await page.goto("/portfolio/demo/professional-service-consultation-funnel", { waitUntil: "domcontentloaded" });
  nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Expertise for what's next" })).toBeVisible();
  await nav.getByRole("button", { name: "Our approach" }).click();
  await expect(page.getByRole("heading", { name: "From question to direction." })).toBeVisible();

  await page.goto("/portfolio/demo/clinic-booking-funnel", { waitUntil: "domcontentloaded" });
  nav = page.getByRole("navigation", { name: "Website navigation" });
  await nav.getByRole("button", { name: "Services" }).click();
  await expect(page.getByRole("heading", { name: "Care tailored to you" })).toBeVisible();
  await nav.getByRole("button", { name: "First visit" }).click();
  await expect(page.getByRole("heading", { name: "Know what to expect." })).toBeVisible();
});
