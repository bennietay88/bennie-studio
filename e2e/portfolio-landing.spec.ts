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
  await expect(page.getByRole("heading", { name: "Good websites make things clear." })).toBeVisible();
  await expect(page.locator(".portfolio-feature-card")).toHaveCount(4);
  await expect(page.locator(".portfolio-archive-card")).toHaveCount(16);
  for (const title of ["Kinfolk Property", "Form & Field", "Solace Physio", "Arcana Creative"]) {
    await expect(page.getByRole("link", { name: new RegExp("Explore " + title) })).toBeVisible();
  }
  const layoutSpans = await page.locator(".portfolio-archive-card").evaluateAll(nodes =>
    [...new Set(nodes.map(node => {
      const style = getComputedStyle(node);
      return style.gridColumnEnd + "/" + style.gridRowEnd;
    }))],
  );
  expect(layoutSpans.length, "archive cards should use more than one grid composition").toBeGreaterThan(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1443);
});

test("portfolio sector filters and mobile layout remain usable", async ({ page }) => {
  await emptyPortfolioApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/portfolio", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".portfolio-feature-card")).toHaveCount(4);
  await expect(page.locator(".portfolio-archive-card")).toHaveCount(16);
  await page.getByRole("button", { name: "Professional", exact: true }).click();
  await expect(page.locator(".portfolio-archive-card")).toHaveCount(4);
  await expect(page.locator(".portfolio-archive__count")).toContainText("04");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.locator(".portfolio-archive-card")).toHaveCount(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.locator(".portfolio-hero h1")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(323);
  await expect(page.getByRole("link", { name: /Start a website conversation/ })).toHaveAttribute("href", /book-demo/);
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
  await expect(page.getByRole("heading", { name: "Published projects." })).toBeVisible();
  await expect(page.getByRole("link", { name: /Approved client website/ })).toBeVisible();
  await expect(page.getByText(/independent design studies, not commissioned client projects/i)).toBeVisible();
});
