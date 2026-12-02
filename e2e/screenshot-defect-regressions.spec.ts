import { expect, test } from "@playwright/test";

test("marketing footer is legible and uses a compact desktop grid", async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/", {waitUntil:"domcontentloaded"});
  const footer=page.locator(".sfn-footer");
  await expect(footer).toBeVisible();
  const diagnostics=await footer.evaluate(el => {
    const desc=el.querySelector("p");
    const groups=[...el.querySelectorAll(":scope > div:first-child > div")];
    const style=getComputedStyle(el);
    const text=desc?getComputedStyle(desc).color:"";
    return {background:style.backgroundColor,text,gridCols:getComputedStyle(el.querySelector(":scope > div")!).gridTemplateColumns,groups:groups.length};
  });
  expect(diagnostics.background).toBe("rgb(23, 43, 66)");
  expect(diagnostics.text).toBe("rgb(229, 237, 248)");
  expect(diagnostics.gridCols.split(" ").length).toBe(6);
  expect(diagnostics.groups).toBeGreaterThanOrEqual(5);
});

test("all 18 portfolio cards load unique captured website images", async ({page}) => {
  await page.route("**/api/public/studio-showcases", route => route.fulfill({json:{showcases:{}}}));
  await page.goto("/case-studies", {waitUntil:"domcontentloaded"});
  const cards=page.getByTestId("portfolio-card");
  await expect(cards).toHaveCount(18);
  const titles=cards.getByTestId("portfolio-card-title");
  await expect(titles).toHaveCount(18);
  for(const title of await titles.all()){await expect(title).toBeVisible();expect((await title.textContent())?.trim()).toBeTruthy();}
  await expect(cards.getByRole("link",{name:"Live demo"})).toHaveCount(18);
  await expect(page.locator("iframe")).toHaveCount(0);
  const images=cards.getByTestId("portfolio-screenshot");
  await expect(images).toHaveCount(18);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(()=>image.evaluate((node:HTMLImageElement)=>node.complete&&node.naturalWidth>=900)).toBe(true);
  }
  const sources=await images.evaluateAll(nodes=>nodes.map(node=>(node as HTMLImageElement).currentSrc));
  expect(new Set(sources).size).toBe(18);
  expect(sources.every(src=>src.endsWith("-cover.webp"))).toBe(true);
  await expect(page.locator(".portfolio-concept-preview")).toHaveCount(0);
});

test("case study titles and real website walkthroughs work across both viewports", async ({page}) => {
  await page.route("**/api/public/studio-showcases", route => route.fulfill({json:{showcases:{}}}));
  for (const [slug,title] of [["dental-clinic","Dental clinic"],["accounting-firm","Accounting firm"],["event-planning","Event planning studio"]]) {
    const root="/case-studies/showcase/"+slug+"/preview";
    await page.goto("/case-studies/showcase/"+slug,{waitUntil:"domcontentloaded"});
    await expect(page.getByTestId("study-title")).toHaveText(title);
    const section=page.getByTestId("study-live-preview");
    await section.scrollIntoViewIfNeeded();
    const iframe=section.getByTestId("study-live-frame");
    await expect(iframe).toHaveAttribute("src",root);
    await expect(section.getByRole("link",{name:"Open full website"})).toHaveAttribute("href",root);
    const frame=page.frameLocator('[data-testid="study-live-frame"]');
    await expect(frame.locator("main h1")).toBeVisible();
    await section.getByRole("button",{name:"Mobile",exact:true}).click();
    await expect(iframe).toHaveCSS("max-width","390px");
    if(await frame.getByRole("button",{name:"Open demo navigation"}).isVisible()) await frame.getByRole("button",{name:"Open demo navigation"}).click();
    await frame.locator('nav:visible a[href$="/services"]').first().click();
    await expect(frame.locator("main h1")).toBeVisible();
    await section.getByRole("button",{name:"Desktop",exact:true}).click();
    await expect(iframe).toHaveCSS("max-width","100%");
  }
});
test("portfolio opens a full live website and sample enquiry remains local",async({page})=>{
  await page.route("**/api/public/studio-showcases",route=>route.fulfill({json:{showcases:{}}}));
  await page.goto("/case-studies",{waitUntil:"domcontentloaded"});
  await page.getByTestId("portfolio-card").filter({hasText:"Dental clinic"}).getByRole("link",{name:"Live demo"}).click();
  await expect(page).toHaveURL(/dental-clinic\/preview$/);
  await page.goto("/case-studies/showcase/dental-clinic/preview/contact");
  await page.getByLabel("A few words about your project (optional)").fill("Example only");
  await page.getByRole("button",{name:"Preview enquiry summary"}).click();
  await expect(page.getByRole("status")).toContainText("nothing has been submitted");
});
test("unverified prices do not masquerade as monthly quote amounts", async ({page}) => {
  await page.goto("/pricing", {waitUntil:"domcontentloaded"});
  await expect(page.locator(".s28-price-card")).toHaveCount(4);
  const first=page.locator(".s28-price-card").first();
  await expect(first.locator(".s28-price-amount")).toBeVisible();
  await expect(first.locator(".s28-price-amount")).not.toHaveText("Ask for quote");
  await expect(first.locator(".s28-price-amount")).not.toHaveText("By quote");
  // The rate can be live or unavailable. If unavailable, enquiry remains possible
  // but checkout cannot silently use invented fallback dollars.
  if (await first.locator(".s28-price-amount").textContent() === "Price unavailable") {
    await expect(first.locator(".s28-price-period")).toHaveCount(0);
    await expect(first.getByRole("button",{name:/Ask about this plan/i})).toBeEnabled();
  }
});

test("interactive designs load locally hosted industry photography",async({page})=>{
 await page.route("**/api/public/studio-showcases",route=>route.fulfill({json:{showcases:{}}}));
 for(const [slug,source] of Object.entries({
  "dental-clinic":"/template-assets/flagship-clinic.jpg",
  "renovation-contractor":"/template-assets/flagship-renovation.jpg",
  "professional-advisory":"/template-assets/flagship-professional.jpg",
  "tuition-centre":"/template-assets/flagship-education.jpg",
  "beauty-wellness":"/template-assets/flagship-beauty.jpg",
  "accounting-firm":"/images/case-studies/photography/accounting-firm.jpg",
  "physiotherapy-clinic":"/images/case-studies/photography/physiotherapy-clinic.jpg",
  "event-planning":"/images/case-studies/photography/event-planning.jpg"
 })) {
  await page.goto("/case-studies/showcase/"+slug+"/preview",{waitUntil:"domcontentloaded"});
  const photo=page.getByTestId("demo-industry-photo").first();
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute("src",source);
  await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>=500)).toBe(true);
 }
});
