import { expect, test } from "@playwright/test";
import { COMMERCIAL_FALLBACK_PRODUCTS, getCommercialPrice } from "../src/lib/commercialPricing";

const publicRoutes = [
  "/",
  "/services",
  "/about",
  "/resources",
  "/contact",
  "/pricing",
  "/how-it-works",
  "/case-studies",
  "/website-audit",
  "/templates",
  "/generate-preview",
  "/preview/template/dental-clinic-v1",
  "/preview/template/managed-website-agency-v1",
  "/portfolio/sample/dental",
];

function supabaseCorsHeaders(request: any) {
  const requestHeaders = request.headers();
  return {
    // WebKit can omit Origin from the intercepted OPTIONS request snapshot.
    "access-control-allow-origin": requestHeaders.origin || `http://127.0.0.1:${process.env.E2E_PORT || 4173}`,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": requestHeaders["access-control-request-headers"] || "apikey,authorization,content-type,x-client-info,accept-profile,content-profile,prefer,range,x-supabase-api-version",
    "access-control-expose-headers": "content-range,range,content-profile",
    "access-control-max-age": "600",
    "vary": "Origin, Access-Control-Request-Headers",
  };
}

const viewports = [
  { name: "desktop", width: 1440, height: 1000, maxHeadingLines: 3 },
  { name: "tablet", width: 1024, height: 768, maxHeadingLines: 4 },
  { name: "mobile", width: 390, height: 844, maxHeadingLines: 4 },
] as const;

async function mockAnonymousPublicDependencies(page: any) {
  await page.route("**/api/public/site-config", (request: any) => request.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      platform: { maintenanceMode: false, salesPageTitle: "Bennie Studio" },
      landingPage: null,
      policies: [],
      posts: [],
    }),
  }));
  await page.route("https://ipapi.co/json/", (request: any) => request.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ country_code: "US", country_name: "United States" }),
  }));
  const fulfillSupabase = (route: any, body: unknown) => route.fulfill({
    status: route.request().method() === "OPTIONS" ? 204 : 200,
    headers: supabaseCorsHeaders(route.request()),
    ...(route.request().method() === "OPTIONS" ? {} : { contentType: "application/json", body: JSON.stringify(body) }),
  });
  await page.route("**/auth/v1/**", (route: any) => fulfillSupabase(route, { user: null, session: null }));
  await page.route("**/rest/v1/**", (route: any) => fulfillSupabase(route, []));
  await page.route("**/api/public/platform-site-cms", (request: any) => request.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ content: null }),
  }));
  await page.route("**/api/public/studio-showcases", (request: any) => request.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ showcases: {} }),
  }));
  await page.route("**/api/platform-events", (request: any) => request.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true }),
  }));
  await page.route("**/api/public/pricing**", (request: any) => {
    const market = new URL(request.request().url()).searchParams.get("market") || "INTL";
    return request.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        products: COMMERCIAL_FALLBACK_PRODUCTS.map((product) => ({
          ...product,
          price: {
            ...getCommercialPrice(product, market as "MY" | "SG" | "GB" | "INTL"),
            monthlyConfigured: product.salesMotion === "self_serve",
            recurringConfigured: product.salesMotion === "self_serve",
            recurringConfigStatus: product.salesMotion === "self_serve" ? "live" : "draft",
          },
        })),
      }),
    });
  });
}

for (const viewport of viewports) {
  for (const route of publicRoutes) {
    test(`${route} passes ${viewport.name} visual QA`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await mockAnonymousPublicDependencies(page);

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("pageerror", (error) => pageErrors.push(error.message));

      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.ok(), `${route} should return a successful response`).toBeTruthy();
      await page.evaluate(async () => { await document.fonts.ready; });

      const h1 = page.locator("h1:visible").first();
      await expect(h1).toBeVisible({ timeout: 20_000 });
      const heading = await h1.evaluate((node) => {
        const element = node as HTMLElement;
        const styles = getComputedStyle(element);
        const fontSize = parseFloat(styles.fontSize);
        const rawLineHeight = parseFloat(styles.lineHeight);
        const lineHeight = Number.isFinite(rawLineHeight) ? rawLineHeight : fontSize * 1.15;
        const rect = element.getBoundingClientRect();
        return {
          fontSize,
          lines: Math.max(1, Math.round(rect.height / lineHeight)),
          width: rect.width,
          viewport: window.innerWidth,
        };
      });
      expect(heading.lines, `${route} h1 is too tall at ${viewport.name}`).toBeLessThanOrEqual(viewport.maxHeadingLines);
      expect(heading.width, `${route} h1 exceeds viewport at ${viewport.name}`).toBeLessThanOrEqual(viewport.width);

      const layout = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        title: document.title,
      }));
      expect(layout.title.trim().length).toBeGreaterThan(5);
      expect(layout.scrollWidth, `${route} horizontally overflows at ${viewport.name}`).toBeLessThanOrEqual(layout.innerWidth + 2);

      const unnamedActions = await page.locator("a:visible, button:visible").evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const element = node as HTMLElement;
            const text = element.innerText?.trim();
            const aria = element.getAttribute("aria-label")?.trim();
            const title = element.getAttribute("title")?.trim();
            return !text && !aria && !title;
          })
          .map((node) => (node as HTMLElement).outerHTML.slice(0, 220)),
      );
      expect(unnamedActions, `Visible actions on ${route} need accessible names`).toEqual([]);

      const imagesWithoutAlt = await page.locator("img").evaluateAll((nodes) =>
        nodes.filter((node) => !node.hasAttribute("alt")).map((node) => (node as HTMLImageElement).src),
      );
      expect(imagesWithoutAlt, `Images on ${route} need alt attributes`).toEqual([]);

      const brokenVisibleImages = await page.locator("img:visible").evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const image = node as HTMLImageElement;
            const source = new URL(image.src, window.location.href);
            return source.origin === window.location.origin && image.complete && image.naturalWidth === 0;
          })
          .map((node) => (node as HTMLImageElement).src),
      );
      expect(brokenVisibleImages, `Visible images on ${route} must load`).toEqual([]);

      const unsafeLinks = await page.locator("a[href]").evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("href") || "").filter((href) => href === "" || href.startsWith("javascript:")),
      );
      expect(unsafeLinks).toEqual([]);
      expect(consoleErrors, `No browser console errors are allowed on ${route}`).toEqual([]);
      expect(pageErrors, `No page errors are allowed on ${route}`).toEqual([]);
    });
  }
}

test("public navigation uses the app route transition", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockAnonymousPublicDependencies(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Pricing", exact: true }).first().click();
  await expect(page).toHaveURL(/\/pricing$/);
  const transition = page.locator(".bt-public-route-transition");
  await expect(transition).toBeVisible();
  await expect(transition).toHaveClass(/bt-public-route-transition/);
});

test("compact desktop keeps primary navigation accessible", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await mockAnonymousPublicDependencies(page);
  await page.goto("/", { waitUntil: "networkidle" });

  const menu = page.getByRole("button", { name: "Open navigation menu" });
  await expect(menu).toBeVisible();
  await menu.click();

  const dialog = page.getByRole("dialog", { name: "Navigation menu" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Managed Websites", exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Portfolio", exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Services", exact: true })).toBeVisible();
});

test("resources subscription persists before reporting success", async ({ page }) => {
  await mockAnonymousPublicDependencies(page);
  let submittedLead: any = null;
  await page.route("**/api/platform-leads", async (route) => {
    submittedLead = await route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ success: true, leadId: "newsletter-lead" }),
    });
  });

  await page.goto("/resources", { waitUntil: "networkidle" });
  await page.getByText("Want the optional website checklist?").click();
  await page.getByLabel("Email address").fill("reader@example.com");
  await page.getByLabel("Country").selectOption("US");
  await page.getByLabel("Subscribing as").selectOption("business");
  await page.getByRole("checkbox", { name: /Yes, send me website improvement tips/i }).check();
  await page.getByRole("button", { name: "Send me the checklist", exact: true }).click();

  await expect(page.getByRole("status")).toContainText(/Subscription recorded/i);
  expect(submittedLead?.email).toBe("reader@example.com");
  expect(submittedLead?.leadType).toBe("newsletter_opt_in");
  expect(submittedLead?.formName).toBe("Bennie Studio website tips opt-in");
  expect(submittedLead?.marketingConsent).toBe(true);
});

test("contact project brief is captured and carried into the preview", async ({ page }) => {
  await mockAnonymousPublicDependencies(page);
  let submittedLead: any = null;
  await page.route("**/api/platform-leads", async (route) => {
    submittedLead = await route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ success: true, leadId: "contact-lead" }),
    });
  });

  await page.goto("/contact", { waitUntil: "networkidle" });
  await page.locator('input[placeholder="Your name"]').fill("Jane Prospect");
  await page.locator('input[placeholder="Business name"]').fill("Example Advisory");
  await page.locator('input[placeholder="you@business.com"]').fill("jane@example.com");
  await page.locator("select").selectOption({ label: "Website redesign" });
  await page.locator('textarea[placeholder*="goals"]').fill("We need a clearer enquiry path and stronger credibility.");
  await expect(page.getByText("We use your details to respond to this enquiry and continue your preview.")).toBeVisible();

  await page.getByRole("button", { name: "Send brief & continue to preview" }).click();

  await expect(page).toHaveURL(/\/generate-preview\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("mode")).toBe("business");
  expect(url.searchParams.get("source")).toBe("contact");
  expect(url.searchParams.get("name")).toBeNull();
  expect(url.searchParams.get("business")).toBeNull();
  expect(url.searchParams.get("email")).toBeNull();
  expect(url.searchParams.get("problem")).toBeNull();
  expect(submittedLead?.leadType).toBe("project_brief");
  expect(submittedLead?.businessName).toBe("Example Advisory");

  await expect(page.locator("#preview-business")).toHaveValue("Example Advisory");
  await expect(page.locator("#preview-name")).toHaveValue("Jane Prospect");
  await expect(page.locator("#preview-email")).toHaveValue("jane@example.com");
});

test("template selector remains usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAnonymousPublicDependencies(page);
  await page.goto("/templates", { waitUntil: "networkidle" });
  const scroller = page.getByTestId("template-family-scroller");
  await expect(scroller).toBeVisible();
  const concepts = scroller.getByRole("button");
  await expect(concepts).toHaveCount(9);
  await concepts.first().scrollIntoViewIfNeeded();
  await expect(concepts.first()).toBeInViewport();
  await expect(scroller.getByRole("button", { pressed: true })).toHaveCount(1);
  await concepts.nth(1).click();
  await expect(concepts.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#template-detail")).toHaveAttribute("aria-label", /Selected concept:/);
});

test("generated customer site mobile navigation is accessible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAnonymousPublicDependencies(page);
  await page.goto("/preview/template/dental-clinic-v1", { waitUntil: "networkidle" });
  const menu = page.getByRole("button", { name: "Open Menu" }).first();
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  const closeMenu = page.getByRole("button", { name: "Close Menu" }).first();
  await expect(closeMenu).toHaveAttribute("aria-expanded", "true");
});

test("sales journey exposes delivery safeguards and defined scope", async ({ page }) => {
  await mockAnonymousPublicDependencies(page);
  await page.goto("/how-it-works", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "See your website before you commit." })).toBeVisible();
  await expect(page.getByText(/Your approval is required to launch/i)).toBeVisible();

  await page.goto("/pricing", { waitUntil: "networkidle" });
  const plans = page.locator("#plans");
  await expect(plans).toBeVisible();
  const planDetails = plans.locator('section[aria-label="Plan details"]');
  await expect(planDetails).toBeVisible();
  await expect(planDetails.getByText(/You approve the finished site before launch/i)).toBeVisible();
  await expect(page.getByText(/Month-to-month/i).first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /New-customer offer/i })).toHaveCount(0);
});


test("generated managed website preview uses agency architecture and AA-readable text", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await mockAnonymousPublicDependencies(page);

  const leadId = "11111111-1111-4111-8111-111111111111";
  await page.route("**/api/platform-leads", (request: any) => request.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, leadId }),
  }));
  await page.route("**/api/public/preview-intake", (request: any) => request.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      success: true,
      profile: {
        sourceUrl: "https://bennietay.com/",
        businessName: "Bennie Studio",
        description: "Bennie Studio builds and manages conversion-focused websites for service businesses, helping turn visits into enquiries.",
        location: "Kuala Lumpur",
        contactEmail: "hello@bennietay.com",
        contactPhone: "+60123456789",
        services: [
          "Managed website services",
          "Managed Lead-Generation Website",
          "Custom Website Design",
          "Website Audit",
        ],
        heroImage: "/brand-template-preview.svg",
        sourceTitle: "Bennie Studio",
        aiUsed: false,
        estimatedAiCostUsd: 0,
      },
    }),
  }));
  await page.route("**/api/public/preview-site", (request: any) => request.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      success: true,
      businessId: "22222222-2222-4222-8222-222222222222",
      websiteId: "33333333-3333-4333-8333-333333333333",
      shareUrl: "/w/22222222-2222-4222-8222-222222222222",
    }),
  }));

  await page.goto("/generate-preview", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /I already have a website/i }).click();
  const previewUrlInput = page.locator("#preview-url-first");
  await expect(previewUrlInput).toBeVisible({ timeout: 15000 });
  await previewUrlInput.fill("https://bennietay.com");
  await page.locator("#preview-url-business-type").selectOption("web-marketing-agency");
  await page.locator("#preview-name").fill("Bennie Tay");
  await page.locator("#preview-email").fill("bennie@example.com");
  await page.locator("#preview-phone").fill("+60123456789");
  await page.getByRole("button", { name: /Build preview from my URL/i }).click();

  await expect(page.getByText(/\d+-page website concept/i)).toBeVisible({ timeout: 15000 });
  const previewDocument = page.frameLocator('iframe[title="Responsive website preview"]');
  const renderer = previewDocument.locator(".bt-website-renderer").last();
  await expect(renderer).toBeVisible();

  const primary = await renderer.evaluate((node) => getComputedStyle(node).getPropertyValue("--primary").trim());
  expect(primary.toLowerCase()).toBe("#5746e8");

  const primaryNav = renderer.getByRole("navigation", { name: "Main Navigation" });
  const pageLabels = await primaryNav.locator("[data-website-page-nav]").allTextContents();
  const normalizedLabels = pageLabels.map((label) => label.trim()).filter(Boolean);
  for (const required of ["Home", "Services", "About", "Contact"]) {
    expect(normalizedLabels).toContain(required);
  }
  expect(normalizedLabels.length).toBeGreaterThanOrEqual(3);
  expect(normalizedLabels.length).toBeLessThanOrEqual(5);
  expect(normalizedLabels).not.toContain("Programs");

  const auditVisibleTextContrast = async () => renderer.locator("main").evaluate((root) => {
    const parseColor = (value: string) => {
      const match = value.match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
      if (parts.length < 3 || parts.some((part, index) => index < 3 && !Number.isFinite(part))) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 };
    };
    const channel = (value: number) => {
      const normalized = value / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (color: { r: number; g: number; b: number }) =>
      0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
    const ratio = (foreground: { r: number; g: number; b: number }, background: { r: number; g: number; b: number }) => {
      const a = luminance(foreground);
      const b = luminance(background);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };

    const candidates = Array.from(root.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li,label,a,button,span"))
      .filter((node) => {
        const element = node as HTMLElement;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return Boolean(element.innerText?.trim()) && rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      });

    const failures: Array<{ text: string; ratio: number; threshold: number; color: string; background: string }> = [];
    for (const node of candidates) {
      const element = node as HTMLElement;
      const style = getComputedStyle(element);
      const foreground = parseColor(style.color);
      if (!foreground || foreground.a < 0.95) continue;

      let cursor: HTMLElement | null = element;
      let background: ReturnType<typeof parseColor> = null;
      let complexSurface = false;
      while (cursor && root.contains(cursor)) {
        const cursorStyle = getComputedStyle(cursor);
        if (cursorStyle.backgroundImage && cursorStyle.backgroundImage !== "none") {
          complexSurface = true;
          break;
        }
        const candidate = parseColor(cursorStyle.backgroundColor);
        if (candidate && candidate.a >= 0.98) {
          background = candidate;
          break;
        }
        if (candidate && candidate.a > 0 && candidate.a < 0.98) {
          complexSurface = true;
          break;
        }
        cursor = cursor.parentElement;
      }
      if (complexSurface || !background) continue;

      const fontSize = Number.parseFloat(style.fontSize);
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
      const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const threshold = large ? 3 : 4.5;
      const measured = ratio(foreground, background);
      if (measured + 0.01 < threshold) {
        failures.push({
          text: element.innerText.trim().slice(0, 100),
          ratio: Number(measured.toFixed(2)),
          threshold,
          color: style.color,
          background: "rgb(" + background.r + ", " + background.g + ", " + background.b + ")",
        });
      }
    }
    return failures.slice(0, 20);
  });

  for (const title of ["Home", "Services", "About", "Contact"]) {
    const navButton = renderer.locator("nav button").filter({ hasText: title }).first();
    if (title !== "Home") await navButton.click();
    await expect(renderer.locator("main h1").first()).toBeVisible();
    const failures = await auditVisibleTextContrast();
    expect(failures, title + " generated preview has low-contrast visible text").toEqual([]);
  }
});

test("personal preview context never populates another browser session", async ({ page, browser }) => {
  await mockAnonymousPublicDependencies(page);
  await page.goto("/generate-preview", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    sessionStorage.setItem("bt_preview_intent", JSON.stringify({
      previewGenerationVersion: 3,
      contactName: "Private Visitor",
      businessName: "Private Studio",
      email: "private@example.test",
      createdAt: new Date().toISOString(),
    }));
  });
  const separate = await browser.newContext();
  try {
    const guest = await separate.newPage();
    await mockAnonymousPublicDependencies(guest);
    await guest.goto("/generate-preview", { waitUntil: "networkidle" });
    await expect(guest.locator("#preview-email")).not.toHaveValue("private@example.test");
    await expect(guest.locator("#preview-name")).not.toHaveValue("Private Visitor");
    await expect(guest.locator("#preview-business")).not.toHaveValue("Private Studio");
  } finally {
    await separate.close();
  }
});

test("public routes settle from temporary loading under normal network latency", async ({ page }) => {
  await mockAnonymousPublicDependencies(page);
  await page.route("**/api/public/platform-site-cms", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ content: null }) });
  });
  for (const path of ["/about","/personal-profile","/managed-website-vs-diy","/book-demo","/resources","/templates"]) {
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.ok(), path).toBeTruthy();
    await expect(page.locator("h1:visible").first(), path).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[role='alert']:visible")).toHaveCount(0);
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
    expect(overflow, path).toBeLessThanOrEqual(3);
  }
});

test("mobile plan comparisons are readable without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAnonymousPublicDependencies(page);
  await page.goto("/pricing", { waitUntil: "networkidle" });
  // The comparison is a labeled stacked card group, not a horizontally scrolling table.
  const mobile = page.locator('[aria-label="Mobile managed website plan comparison"]');
  await expect(mobile).toBeVisible();
  await expect(mobile.locator("section[aria-label$='plan scope']")).toHaveCount(4);
  await expect(page.locator(".s28-compare-scroll")).toBeHidden();
  const extra = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
  expect(extra).toBeLessThanOrEqual(3);
});

test("contact form supports keyboard focus, labeled controls and accessible submission errors", async ({ page }) => {
  await mockAnonymousPublicDependencies(page);
  await page.route("**/api/platform-leads", async (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Temporarily unavailable" }) }));
  await page.goto("/contact", { waitUntil: "networkidle" });
  const name = page.getByPlaceholder("Your name");
  const company = page.getByPlaceholder("Business name", { exact: true });
  await name.focus();
  await page.keyboard.press("Tab");
  await expect(company).toBeFocused();
  const focus = await company.evaluate((node) => {
    const style = getComputedStyle(node);
    return { outline: style.outlineStyle, border: style.borderColor, shadow: style.boxShadow };
  });
  expect(focus.outline !== "none" || focus.shadow !== "none").toBeTruthy();
  await name.fill("Demo Visitor");
  await company.fill("Demo Company");
  await page.getByPlaceholder("you@business.com").fill("demo@example.test");
  await page.getByRole("button", { name: "Send brief & continue to preview" }).click();
  await expect(page.getByRole("alert")).toContainText(/temporarily unavailable/i);
  await expect(page).toHaveURL(/\/contact/);
});
