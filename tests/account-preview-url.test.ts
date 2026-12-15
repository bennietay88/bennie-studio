import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = (path: string) => readFileSync(path, "utf8");

test("clean account preview is auth-scoped and ignores URL-selected website IDs", () => {
  const route=source("src/components/AccountWebsitePreview.tsx");
  const renderer=source("src/components/WebsiteRenderer.tsx");
  assert.ok(route.includes('allowedRoles={["business_admin", "staff", "client"]}'));
  assert.ok(route.includes("businessId = profile?.businessId"));
  assert.ok(route.includes("businessIdOverride={businessId} isAccountPreview"));
  assert.ok(renderer.includes("const draftPreview = isAccountPreview ||"));
  assert.ok(renderer.includes("const requestedWebsiteId = isAccountPreview ? null"));
  assert.ok(source("src/components/MyWebsitePage.tsx").includes('href="/preview/my-website"'));
});
test("clean route is noindex and older preview and share links remain registered", () => {
  const app=source("src/App.tsx");
  for(const path of ["/preview/my-website","/preview/prospect/:previewId","/p/:previewId","/w/:businessId"]) assert.ok(app.includes('path="'+path+'"'));
  const config=JSON.parse(source("vercel.json"));
  const headers=config.headers.find((entry:any)=>entry.source==="/preview/my-website").headers;
  assert.ok(headers.some((h:any)=>h.key==="Cache-Control"&&h.value==="private, no-store"));
  assert.ok(headers.some((h:any)=>h.key==="X-Robots-Tag"&&h.value==="noindex, nofollow"));
});
