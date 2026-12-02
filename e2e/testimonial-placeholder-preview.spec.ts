import { expect, test } from "@playwright/test";

const businessId = "00000000-0000-4000-8000-000000000301";
const websiteId = "00000000-0000-4000-8000-000000000302";

test("draft preview hides generated testimonials but preserves customer feedback", async ({ page }) => {
  const website = {
    id: websiteId,
    business_id: businessId,
    name: "Preview fixture",
    status: "draft",
    is_primary: true,
    is_internal_pilot: false,
    archived_at: null,
    updated_at: new Date().toISOString(),
    theme: { designProfile: "trust_authority", primaryColor: "#234567" },
    seo: { title: "Preview fixture", description: "A website preview", keywords: [] },
    pages: [{
      id: "home",
      title: "Home",
      slug: "",
      sections: [
        { id: "hero", type: "hero", isVisible: true, content: { headline: "A real preview", subheadline: "Test content", ctaText: "Contact us" } },
        {
          id: "testimonials",
          type: "testimonials",
          isVisible: true,
          settings: { variant: "editorial_quote" },
          content: {
            title: "What customers say",
            items: [
              { name: "Verified Client", role: "Business Owner", text: "A convincing generated review." },
              { name: "Local Customer", role: "Local Area", text: "The team explained every step and helped us choose the right solution without pressure." },
              { name: "A. Tan", text: "The team explained the schedule clearly and arrived on time." },
            ],
          },
        },
      ],
    }],
  };

  await page.route("**/api/public/site-config", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ platform: { maintenanceMode: false, salesCookieBannerEnabled: false } }),
  }));
  await page.route("**/api/platform-events", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true }),
  }));
  await page.route("**/auth/v1/**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ user: null, session: null }),
  }));
  await page.route("**/rest/v1/**", (route) => {
    const request = route.request();
    const body = new URL(request.url()).pathname.endsWith("/websites") ? [website] : [];
    const headers = {
      "access-control-allow-origin": request.headers().origin || "http://127.0.0.1:4173",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
      "access-control-allow-headers": request.headers()["access-control-request-headers"] || "*",
      "access-control-expose-headers": "content-range,range,content-profile",
      "content-range": `0-${Math.max(0, body.length - 1)}/${body.length}`,
    };
    return request.method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers })
      : route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify(body) });
  });

  await page.goto(`/w/${businessId}?draft=1&website=${websiteId}`);

  await expect(page.getByRole("heading", { name: "A real preview" })).toBeVisible();
  await expect(page.getByText("Only customer-supplied feedback is shown here.")).toBeVisible();
  await expect(page.getByText("A. Tan")).toBeVisible();
  await expect(page.getByText("Verified Client")).toHaveCount(0);
  await expect(page.getByText("Local Customer")).toHaveCount(0);
  await expect(page.getByText("A convincing generated review.")).toHaveCount(0);
});
