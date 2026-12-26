import test from "node:test";
import assert from "node:assert/strict";
import { crawlOrganicSite } from "../server/seo/siteCrawler.js";

const html = (links = "") => `<!doctype html><html><head><title>Page</title></head><body>${links}</body></html>`;
function response(body, status = 200, type = "text/html") {
  return new Response(body, { status, headers: { "content-type": type } });
}

test("bounded crawler discovers sitemap and same-origin links only", async () => {
  const calls: string[] = [];
  const fetchPage = async (url: string) => {
    calls.push(url);
    if (url.endsWith("/robots.txt")) return { response: response("User-agent: *", 200, "text/plain"), finalUrl: url };
    if (url.endsWith("/sitemap.xml")) return { response: response("<urlset><url><loc>https://example.com/about</loc></url></urlset>", 200, "application/xml"), finalUrl: url };
    if (url.endsWith("/")) return { response: response(html('<a href="/services">Services</a><a href="https://other.example/x">External</a>')), finalUrl: url };
    return { response: response(html()), finalUrl: url };
  };
  const result = await crawlOrganicSite("https://example.com", fetchPage, { maxPages: 5 });
  assert.equal(result.pages.length, 3);
  assert.equal(result.sitemapFound, true);
  assert.equal(result.robotsTxtFound, true);
  assert.ok(result.pages.every((page) => new URL(page.url).hostname === "example.com"));
  assert.ok(!calls.some((url) => url.includes("other.example")));
});

test("crawler enforces page cap and records failed pages", async () => {
  const fetchPage = async (url: string) => {
    if (url.endsWith("/robots.txt") || url.endsWith("/sitemap.xml")) throw new Error("not found");
    if (url.endsWith("/")) return { response: response(html('<a href="/a">A</a><a href="/b">B</a>')), finalUrl: url };
    throw new Error("fetch failed");
  };
  const result = await crawlOrganicSite("https://example.com", fetchPage, { maxPages: 2 });
  assert.equal(result.pages.length, 1);
  assert.equal(result.failedUrls.length, 1);
});

test("crawler rejects non-public/non-web start targets", async () => {
  await assert.rejects(() => crawlOrganicSite("file:///etc/passwd", async () => { throw new Error("must not fetch"); }));
  await assert.rejects(() => crawlOrganicSite("http://127.0.0.1", async () => { throw new Error("must not fetch"); }));
});


test("crawler respects robots disallow rules and records HTTP failures", async () => {
  const fetchPage = async (url: string) => {
    if (url.endsWith("/robots.txt")) return { response: response("User-agent: *\nDisallow: /private\nAllow: /private/public"), finalUrl: url };
    if (url.endsWith("/sitemap.xml")) return { response: response("<urlset><url><loc>https://example.com/private</loc></url><url><loc>https://example.com/private/public</loc></url><url><loc>https://example.com/missing</loc></url></urlset>", 200, "application/xml"), finalUrl: url };
    if (url.endsWith("/")) return { response: response(html()), finalUrl: url };
    if (url.endsWith("/missing")) return { response: response("Not found", 404), finalUrl: url };
    return { response: response(html()), finalUrl: url };
  };
  const result = await crawlOrganicSite("https://example.com", fetchPage, { maxPages: 10 });
  assert.ok(!result.pages.some((page) => page.url.endsWith("/private")));
  assert.ok(result.pages.some((page) => page.url.endsWith("/private/public")));
  assert.ok(result.failedUrls.some((url) => url.endsWith("/missing")));
  assert.ok(result.skippedUrls >= 1);
});
