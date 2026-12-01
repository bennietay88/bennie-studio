import {test,expect} from "@playwright/test";
for (const path of ["/","/services","/pricing","/case-studies","/book-demo","/resources"]) {
  test("public first-paint shell is readable before React: "+path, async ({page})=>{
    await page.route("**/assets/*.js", route=>route.abort());
    await page.goto(path,{waitUntil:"domcontentloaded"});
    await expect(page.locator("#bt-public-start")).toBeVisible();
    await expect(page.locator("#bt-public-start h1")).toBeVisible();
    await expect(page.locator("#bt-public-start .bt-start-actions a[href='/generate-preview']")).toBeVisible();
    await expect(page.locator("#bt-public-start .bt-start-nav a[href='/generate-preview']")).toBeVisible();
  });
}
test("dashboard never receives the public first-paint shell",async({page})=>{
  await page.route("**/assets/*.js", route=>route.abort());
  await page.goto("/dashboard",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#bt-public-start")).toBeHidden();
});
