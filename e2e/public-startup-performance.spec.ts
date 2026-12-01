import { test, expect } from "@playwright/test";

test("homepage renders actual React content while public CMS requests are pending", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/public/platform-site-cms", async route => {
    await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({content:null}) });
  });
  await page.route("**/api/public/studio-showcases", async route => {
    await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({showcases:{},portfolio:null}) });
  });
  try {
    await page.goto("/", {waitUntil:"domcontentloaded"});
    await expect(page.locator("#root").getByRole("heading", {level:1}).first()).toBeVisible({timeout: 2000});
    await expect(page.locator("#bt-public-start")).toHaveCount(0);
    await expect(page.locator("#root").getByText("Loading…", {exact:true})).toHaveCount(0);
  } finally { release(); }
});

test("static homepage shell never appears on login", async ({ page }) => {
  await page.goto("/login", {waitUntil:"domcontentloaded"});
  await expect(page.locator("#bt-public-start")).toBeHidden();
});
