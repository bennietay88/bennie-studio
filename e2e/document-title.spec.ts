import { test, expect } from "@playwright/test";

const cases = [
  ["/", /websites/i],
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
    await expect(page.locator("head > title")).not.toHaveText(/^\s*$/);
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
  await expect(page).toHaveTitle(/websites/i);
  await expect(page.locator("head > title")).toHaveCount(1);
});
