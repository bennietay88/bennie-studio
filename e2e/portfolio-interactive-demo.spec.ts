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
  await page.setViewportSize({ width: 1440, height: 960 });
});

test("Form & Field has project browsing, detail panels, approach and a local enquiry preview", async ({ page }) => {
  await page.goto("/portfolio/demo/form-and-field-architecture", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Where form meets living." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Spaces shaped around everyday life." })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Concept website navigation" });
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

  await nav.getByRole("button", { name: "Contact" }).click();
  await page.getByLabel("What are you planning?").selectOption("A renovation");
  await page.getByLabel("Where are you in the process?").selectOption("Ready to discuss a brief");
  await page.getByRole("button", { name: /Preview project enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("A renovation");
  await expect(page.getByRole("status")).toContainText("Nothing has been submitted");
});

test("Solace has selectable care pathways, first-visit FAQs and an appointment enquiry preview", async ({ page }) => {
  await page.goto("/portfolio/demo/solace-physiotherapy", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Move better. Feel more yourself." })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Concept website navigation" });
  await nav.getByRole("button", { name: "Care" }).click();
  await expect(page.getByRole("heading", { name: "Explore care pathways." })).toBeVisible();
  await page.getByRole("button", { name: "Sports recovery" }).click();
  await expect(page.getByRole("heading", { name: "Sports recovery" })).toBeVisible();
  await expect(page.getByText(/A qualified practitioner can discuss/)).toBeVisible();

  await nav.getByRole("button", { name: "First visit" }).click();
  await expect(page.getByRole("heading", { name: "Know what to expect." })).toBeVisible();
  const faq = page.getByRole("button", { name: /What happens at the first appointment/ });
  await faq.click();
  await expect(faq).toHaveAttribute("aria-expanded", "true");

  await nav.getByRole("button", { name: "Contact" }).click();
  await page.getByLabel("What would you like to discuss?").selectOption("Sports recovery");
  await page.getByRole("button", { name: /Preview appointment enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("Sports recovery");
  await expect(page.getByRole("status")).toContainText("Nothing has been submitted");
});

test("Arcana has filterable work, expanded capability detail and a project brief preview", async ({ page }) => {
  await page.goto("/portfolio/demo/arcana-creative-agency", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Make a little noise. Mean every word." })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Concept website navigation" });
  await nav.getByRole("button", { name: "Work" }).click();
  await expect(page.getByRole("heading", { name: "Selected work." })).toBeVisible();
  await page.getByRole("button", { name: "Digital", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A digital experience" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A distinctive identity" })).toHaveCount(0);

  await nav.getByRole("button", { name: "Capabilities" }).click();
  await expect(page.getByRole("heading", { name: "From the first idea to the final experience." })).toBeVisible();
  await page.getByRole("button", { name: /Digital identity/ }).click();
  await expect(page.getByRole("button", { name: /Digital identity/ })).toHaveAttribute("aria-expanded", "true");

  await nav.getByRole("button", { name: "Contact" }).click();
  await page.getByLabel("What do you need help with?").selectOption("Digital experience");
  await page.getByRole("button", { name: /Preview project enquiry/ }).click();
  await expect(page.getByRole("status")).toContainText("Digital experience");
  await expect(page.getByRole("status")).toContainText("Nothing has been submitted");
});

test("Kinfolk has searchable listings, saved homes, property details and a viewing-request preview", async ({ page }) => {
  await page.goto("/portfolio/demo/kinfolk-property-group", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Find where life feels right." })).toBeVisible();
  await page.getByRole("navigation", { name: "Property navigation" }).getByRole("button", { name: "Find a home" }).click();
  await expect(page.locator("article")).toHaveCount(6);

  await page.getByLabel("Property type").selectOption("Apartment");
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByPlaceholder("Name, type or area").fill("Riverside");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Riverside Apartment" })).toBeVisible();
  await page.getByRole("article").getByRole("button", { name: "Save Riverside Apartment" }).click();
  await page.getByRole("article").getByRole("button", { name: "View property" }).click();
  await expect(page.getByRole("heading", { name: "Riverside Apartment" })).toBeVisible();
  await page.getByRole("button", { name: "Arrange a viewing" }).click();
  await page.getByLabel("Preferred time").selectOption("Weekday evening");
  await page.getByRole("button", { name: /Preview viewing request/ }).click();
  await expect(page.getByRole("status")).toContainText("Viewing preview ready");
  await expect(page.getByRole("status")).toContainText("Weekday evening");
  await expect(page.getByRole("status")).toContainText("Nothing has been sent");
});
