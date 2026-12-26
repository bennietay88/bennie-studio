import {test,expect} from "@playwright/test";
for (const path of ["/","/services","/pricing","/case-studies","/book-demo","/resources"]) {
  test("public first-paint shell is readable before React: "+path, async ({page})=>{
    await page.route("**/assets/*.js", route=>route.abort());
    await page.goto(path,{waitUntil:"domcontentloaded"});
    await expect(page.locator("#bt-public-start")).toBeVisible();
    const startupHeading = page.locator("#bt-public-start").getByRole("heading", { level: 1 });
    await expect(startupHeading).toHaveCount(1);
    await expect(startupHeading).toBeVisible();
    await expect(startupHeading).toHaveText(/\S/);
    await expect(page.locator("#bt-public-start h1")).toHaveCount(0);
    const destination = "/generate-preview";
    await expect(page.locator("#bt-public-start .bt-start-actions a[href='" + destination + "']")).toBeVisible();
    await expect(page.locator("#bt-public-start .bt-start-nav a[href='" + destination + "']")).toBeVisible();
  });
}
test("dashboard never receives the public first-paint shell or its hero image",async({page})=>{
  await page.route("**/assets/*.js", route=>route.abort());
  const studyImageRequests:string[]=[];
  page.on("request",request=>{
    if(request.url().endsWith("/template-assets/flagship-renovation.jpg")) studyImageRequests.push(request.url());
  });
  await page.goto("/dashboard",{waitUntil:"domcontentloaded"});
  await expect(page.locator("#bt-public-start")).toBeHidden();
  await expect(page.locator('#bt-public-start img[data-bt-home-src]')).not.toHaveAttribute("src",/.+/);
  expect(studyImageRequests).toHaveLength(0);
});

test("homepage first paint shows the actual hero example rather than an empty loading panel",async({page})=>{
  await page.route("**/assets/*.js", route=>route.abort());
  await page.goto("/",{waitUntil:"domcontentloaded"});
  const first=page.locator("#bt-public-start[data-bt-home]");
  await expect(first.getByRole("heading",{name:"A business website built and managed around your customers."})).toBeVisible();
  await expect(first.getByText("Make the next quote feel easy.",{exact:true})).toBeVisible();
  await expect(first.locator('img[src="/template-assets/flagship-renovation.jpg"]')).toBeVisible();
  await expect(first.getByRole("link",{name:"See my free website preview"})).toHaveAttribute("href","/generate-preview");
  await expect(first.locator(".bt-start-actions a[href=\"/services\"]")).toBeVisible();
  await expect(first.locator(".bt-start-art")).toHaveCount(0);
  await expect(page.getByRole("status",{name:"Preparing page"})).toHaveCount(0);
});
