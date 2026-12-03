import { test, expect } from "@playwright/test";

const cases = [
  ["/", /managed business websites/i],
  ["/pricing", /pricing/i],
  ["/services", /website/i],
  ["/generate-preview", /preview|direction/i],
  ["/privacy", /privacy/i],
  ["/resources/website-launch-checklist", /launch checklist/i],
  ["/case-studies/showcase/dental-clinic", /dental/i],
  ["/clinic-website-design", /clinic/i],
  ["/personal-profile", /personal profile/i],
] as const;

for (const [path, expected] of cases) {
  test("exactly one non-empty rendered document title: " + path, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("#root h1").first()).toBeVisible();
    await expect(page).toHaveTitle(expected);
    await expect(page.locator("head > title")).toHaveCount(1);
    // Playwright's visible-text extraction skips document-head elements.
    // Inspect the actual DOM content, retaining the non-empty assertion.
    await expect.poll(async () => (await page.locator("head > title").textContent())?.trim() || "").toMatch(/\S/);
    await expect(page.locator('head meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('head meta[name="description"]')).not.toHaveAttribute("content", /^\s*$/);
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('head meta[name="robots"]')).toHaveCount(1);
    for (const selector of ['meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:image"]', 'meta[property="og:url"]', 'meta[name="twitter:card"]', 'meta[name="referrer"]']) {
      expect(await page.locator("head " + selector).count(), path + ": " + selector).toBeLessThanOrEqual(1);
    }
  });
}

test("client navigation replaces rather than appends the document title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#root h1").first()).toBeVisible();
  await expect(page.locator("head > title")).toHaveCount(1);
  await page.locator('#root a[href="/pricing"]:visible').first().click();
  await expect(page).toHaveURL(/\/pricing\/?$/);
  await expect(page).toHaveTitle(/pricing/i);
  await expect(page.locator("head > title")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page).toHaveTitle(/managed business websites/i);
  await expect(page.locator("head > title")).toHaveCount(1);
});

test("route navigation replaces description and canonical without leaking private robots", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#root h1").first()).toBeVisible();
  const description = await page.locator('head meta[name="description"]').getAttribute("content");
  await page.locator('#root a[href="/pricing"]:visible').first().click();
  await expect(page).toHaveURL(/\/pricing\/?$/);
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute("href", "https://app.bennietay.com/pricing");
  await expect(page.locator('head meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('head meta[name="description"]')).not.toHaveAttribute("content", description || "");
  await page.goto("/login");
  await expect(page.locator('head meta[name="robots"]')).toHaveCount(1);
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /nofollow/);
  await page.goto("/pricing");
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /^(?!.*noindex).*index/);
});

// The expanded catalog must not inherit homepage metadata before or after hydration.
import { DEFAULT_PORTFOLIO_ITEMS } from "../src/lib/portfolioCatalog";
import { portfolioSeoTitle } from "../src/lib/publicSeoTitles";
for (const item of DEFAULT_PORTFOLIO_ITEMS.filter(item => item.published)) {
  test("portfolio title budget: " + item.slug, async ({ page }) => {
    await page.goto("/case-studies/showcase/" + item.slug);
    await expect(page).toHaveTitle(portfolioSeoTitle(item.slug, item.title));
    await expect(page.locator("head > title")).toHaveCount(1);
    expect((await page.title()).length).toBeLessThanOrEqual(60);
  });
}
