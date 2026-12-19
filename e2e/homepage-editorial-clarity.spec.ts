import { expect, test } from "@playwright/test";

test("homepage removes dated branding and curates exactly three uniquely numbered concepts", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const main = page.locator("main");
  await expect(main).not.toContainText(/est\\.\\s*2026/i);
  const cards = main.locator(".sfn-work-card");
  await expect(cards).toHaveCount(3);
  const labels = await cards.locator(".sfn-work-card-top > span:first-child").allTextContents();
  expect(labels.map((label) => label.trim().slice(0, 2))).toEqual(["01", "02", "03"]);
  await expect(main.getByRole("heading", { name: "Different businesses. Different design directions." })).toBeVisible();
});

test("all four process steps are visible without previous or next controls", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const process = page.locator(".c26-process");
  const steps = process.locator(".sfn-timeline-all > li");
  await expect(steps).toHaveCount(4);
  for (const [index, title] of ["Share your business", "Review your preview", "Approve, build and launch", "Ongoing website care"].entries()) {
    await expect(steps.nth(index).getByRole("heading", { name: title })).toBeVisible();
  }
  await expect(process.getByRole("button", { name: /Previous step|Next step/i })).toHaveCount(0);
});

test("homepage footer is clean with no newsletter or empty signup disclosure", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("footer")).toBeVisible();
  await expect(page.locator("footer").getByRole("form", { name: "Website tips email signup" })).toHaveCount(0);
  await expect(page.locator(".c26-footer-newsletter")).toHaveCount(0);
  await expect(page.locator("footer").getByText(/Website improvement tips/i)).toHaveCount(0);
  await expect(page.locator("footer").getByRole("link", { name: /^B Bennie Studio$/i })).toHaveAttribute("href", "/");
});

test("pricing offers two highlighted plans and preserves the other product links", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const plans = page.locator("#plans");
  await expect(plans.locator("article")).toHaveCount(2);
  for (const name of ["Managed Website", "Website Growth"]) {
    await expect(plans.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expect(plans.getByRole("link", { name: "Personal Profile" })).toBeVisible();
  await expect(plans.getByRole("link", { name: "Growth Partner" })).toBeVisible();
});

for (const width of [320, 390, 768, 1440]) {
  test("homepage layout and headline remain readable at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const docWidth = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
    expect(docWidth).toBeLessThanOrEqual(width + 3);
    const heading = page.locator(".sfn-signature-window .sfn-concept-title");
    await expect(heading).toBeVisible();
    const styles = await heading.evaluate(el => ({
      wordBreak: getComputedStyle(el).wordBreak,
      overflowWrap: getComputedStyle(el).overflowWrap,
      fontSize: parseFloat(getComputedStyle(el).fontSize),
    }));
    expect(styles.wordBreak).toBe("normal");
    expect(styles.overflowWrap).toBe("normal");
    expect(styles.fontSize).toBeGreaterThanOrEqual(20);
    const processHeading = await page.locator(".c26-process h2").evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    const proofHeading = await page.locator(".c27-studio-proof h2").evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(Math.abs(processHeading - proofHeading)).toBeLessThan(3);
  });
}

test("process is singular, with a real founder byline and a visual proof section", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".c26-process")).toHaveCount(1);
  await expect(page.locator(".c26-services")).toHaveCount(0);
  const proof = page.locator(".c27-studio-proof");
  await expect(proof.getByText("Bennie Tay", { exact: true })).toBeVisible();
  await expect(proof.locator(".c27-proof-browser")).toBeVisible();
  await expect(page.locator(".sfn-work-card .c27-work-browser")).toHaveCount(3);
  await expect(page.locator(".sfn-work-card .sfn-concept-cta")).toHaveCount(3);
});

test("pricing has distinct calls to action and prominent secondary plans", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const pricing = page.locator("#plans");
  await expect(pricing.getByRole("button", { name: /See my free website preview/i })).toBeVisible();
  await expect(pricing.getByRole("button", { name: /View Managed Website plan/i })).toBeVisible();
  await expect(pricing.locator(".c27-alternative-option")).toHaveCount(2);
});


// Guard the full visual stage, including its controls and disclosure, rather
// than checking only whether the top of the mockup happens to be visible.
for (const viewport of [{width:1280,height:720},{width:1366,height:768},{width:1440,height:900},{width:1920,height:1080}]) {
  test(`homepage showcase fits the first desktop viewport at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const stage = page.locator(".sfn-hero .sfn-signature");
    await expect(stage).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const tabs = stage.getByRole("tab");
    await expect(tabs).toHaveCount(3);
    for (let index = 0; index < 3; index++) {
      // Keyboard/programmatic activation avoids unrelated first-visit overlays;
      // actual keyboard and pointer interaction are covered by creative-redesign.
      await tabs.nth(index).evaluate((el: HTMLButtonElement) => el.click());
      await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true");
      await expect.poll(async () => stage.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const controls = el.querySelector(".sfn-signature-controls")!.getBoundingClientRect();
        const link = el.querySelector(".sfn-signature-story a")!.getBoundingClientRect();
        const header = document.querySelector(".sfn-header")!.getBoundingClientRect();
        return bounds.top >= header.bottom - 2 && bounds.bottom <= window.innerHeight + 2
          && controls.bottom <= bounds.bottom && link.bottom <= bounds.bottom
          && bounds.right <= window.innerWidth + 2;
      }), {message:"Complete hero showcase should fit without scrolling"}).toBe(true);
    }
  });
}


for (const width of [320, 390, 768, 1440]) {
  test("homepage comparison is legible and supports full views at " + width + "px", async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.goto("/", {waitUntil:"domcontentloaded"});
    const comparison = page.locator(".bt-studio-comparison .bt-comparison-editorial");
    const slider = comparison.getByRole("slider");
    await expect(slider).toHaveValue("50");
    const modes = comparison.getByRole("group",{name:"Comparison view"});
    for (const [name,value] of [["Basic","100"],["Refined","0"],["Compare","50"]]) {
      const button = modes.getByRole("button",{name,exact:true});
      await button.evaluate((el: HTMLButtonElement) => el.click());
      await expect(button).toHaveAttribute("aria-pressed","true");
      await expect(slider).toHaveValue(value);
      if (name === "Basic") await expect(comparison.locator(".bt-comparison-right")).toBeHidden();
      if (name === "Refined") await expect(comparison.locator(".bt-comparison-left")).toBeHidden();
    }
    await slider.focus();
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue("51");
    await comparison.getByRole("button",{name:"Reset",exact:true}).evaluate((el:HTMLButtonElement)=>el.click());
    await expect(slider).toHaveValue("50");
    for (const variant of ["basic","refined"]) {
      const copy = comparison.locator(".bt-design-"+variant+" .bt-design-copy p");
      const metrics = await copy.evaluate(el=>{
        const style=getComputedStyle(el);
        const background=getComputedStyle(el.closest(".bt-design-example")!).backgroundColor;
        const luminance=(value:string)=>{
          const rgb=(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4));
          return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
        };
        const a=luminance(style.color), b=luminance(background);
        return {fontSize:parseFloat(style.fontSize),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      });
      expect(metrics.fontSize).toBeGreaterThanOrEqual(15);
      expect(metrics.ratio).toBeGreaterThanOrEqual(4.5);
    }
    const first = page.locator(".c26-value-item").first();
    expect(await first.evaluate(el=>parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(10);
    expect(await page.locator(".c26-value-items").evaluate(el=>parseFloat(getComputedStyle(el).marginTop))).toBeGreaterThanOrEqual(14);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+3);
  });
}
