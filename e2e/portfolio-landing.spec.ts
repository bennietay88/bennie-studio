import { expect, test } from "@playwright/test";

const emptyPortfolioApi = async (page: import("@playwright/test").Page) => {
  await page.route("**/api/public/portfolio-cms/portfolio", route =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
};

test("portfolio presents four signature concepts and a distinct sixteen-study archive on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await emptyPortfolioApi(page);
  await page.goto("/portfolio", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Website design portfolio" })).toBeVisible();
  await expect(page.locator(".portfolio-selected-card")).toHaveCount(4);
  await expect(page.locator(".portfolio-more-card")).toHaveCount(16);
  for (const title of ["Kinfolk Property", "Form & Field", "Solace Physio", "Arcana Creative"]) {
    await expect(page.getByRole("link", { name: new RegExp("View " + title + " design study") })).toBeVisible();
  }
  const layoutAssignments = await page.locator(".portfolio-more-card").evaluateAll(nodes =>
    nodes.map(node => node.getAttribute("data-layout")),
  );
  expect(new Set(layoutAssignments).size, "each archive study should have its own layout treatment").toBe(16);
  expect(layoutAssignments.every(Boolean)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1443);
});

test("portfolio sector filters and mobile layout remain usable", async ({ page }) => {
  await emptyPortfolioApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/portfolio", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".portfolio-selected-card")).toHaveCount(4);
  await expect(page.locator(".portfolio-more-card")).toHaveCount(16);
  await page.getByRole("button", { name: "Professional", exact: true }).click();
  await expect(page.locator(".portfolio-more-card")).toHaveCount(4);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.locator(".portfolio-more-card")).toHaveCount(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.locator(".portfolio-intro h1")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(323);
  await expect(page.locator(".portfolio-intro .portfolio-button")).toHaveAttribute("href", /book-demo/);
});

test("approved published work remains separate from concept studies", async ({ page }) => {
  await page.route("**/api/public/portfolio-cms/portfolio", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify([{
      id: "verified-client-project",
      title: "Approved client website",
      description: "Published project description.",
      image: "",
      classification: "Client Project",
      industry: "Professional Services",
      challenge: "Clarify the service.",
      solution: "A clear visitor journey.",
    }]),
  }));
  await page.goto("/portfolio", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Client projects" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Approved client website/ })).toBeVisible();
  await expect(page.getByText(/independent design studies use sample content/i)).toBeVisible();
});

test("portfolio cards use fixed artwork and previews lead to related pages", async ({page}) => {
  await emptyPortfolioApi(page);
  await page.goto("/portfolio");
  const covers = page.locator(".portfolio-redesign article a[class$='__image'] img");
  await expect(covers).toHaveCount(20);
  await covers.evaluateAll(images => Promise.all(images.map(image => {
    const cover = image as HTMLImageElement;
    cover.loading = "eager";
    return cover.decode();
  })));
  await expect(page.getByRole("link", {name: "Interactive preview"})).toHaveCount(20);
  await page.goto("/portfolio/demo/arcana-creative-agency/capabilities");
  await page.getByRole("button", {name: /Digital identity/}).click();
  await expect(page.getByRole("heading", {name: "Vaultcloud / Product site"})).toBeVisible();
  await expect(page.getByTestId("studio-conversion").locator('a[href="/pricing"]')).toBeVisible();
  await expect(page.getByRole("navigation", {name: "Related pages"}).getByRole("link")).toHaveCount(4);
});
