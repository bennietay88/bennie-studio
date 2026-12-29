#!/usr/bin/env node
/**
 * Read-only acceptance check for a dedicated Bennie Studio staging WordPress site.
 *
 * Required env:
 *   WP_STAGING_URL=https://staging.example.com
 *   WP_STAGING_USER=...
 *   WP_STAGING_APP_PASSWORD=...   (WordPress Application Password)
 *
 * Optional:
 *   WP_EXPECTED_PROJECT_ID=...
 *   WP_GROWTH_FORM_PATH=/contact/
 *   WP_BUILDER_MODE=gutenberg|elementor_pro
 *
 * This script makes GET requests only. It never provisions, activates themes,
 * edits content, submits enquiries, sends email, or performs payment actions.
 */
import process from "node:process";

const base = process.env.WP_STAGING_URL || "https://esspace.bennietay.com";
const username = process.env.WP_STAGING_USER;
const appPassword = process.env.WP_STAGING_APP_PASSWORD;
const expectedProject = process.env.WP_EXPECTED_PROJECT_ID;
const expectedBuilder = process.env.WP_BUILDER_MODE || "gutenberg";
const formPath = process.env.WP_GROWTH_FORM_PATH;

if (!base || !username || !appPassword) {
  console.error("Missing WP_STAGING_URL, WP_STAGING_USER, or WP_STAGING_APP_PASSWORD.");
  process.exit(2);
}
if (!["gutenberg", "elementor_pro"].includes(expectedBuilder)) {
  console.error("WP_BUILDER_MODE must be gutenberg or elementor_pro.");
  process.exit(2);
}

const site = new URL(base);
if (site.protocol !== "https:" || site.username || site.password || site.search || site.hash) {
  console.error("WP_STAGING_URL must be a clean HTTPS origin/path without embedded credentials, query, or fragment.");
  process.exit(2);
}
const root = site.href.replace(/\/$/, "");
const auth = "Basic " + Buffer.from(`${username}:${appPassword}`).toString("base64");
const results = [];
let failures = 0;

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, status: "PASS", detail });
    console.log(`PASS  ${name}${detail ? " — " + detail : ""}`);
  } catch (error) {
    failures++;
    results.push({ name, status: "FAIL", detail: error instanceof Error ? error.message : String(error) });
    console.error(`FAIL  ${name} — ${error instanceof Error ? error.message : String(error)}`);
  }
}
async function get(path) {
  const response = await fetch(new URL(path, root), {
    method: "GET",
    headers: { Authorization: auth, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${path}: ${text.slice(0, 240)}`);
  try { return JSON.parse(text); } catch { throw new Error(`Expected JSON from ${path}`); }
}

let health;
let builder;
let pages;
await check("Connector health and version", async () => {
  health = await get("/wp-json/sitefoundry/v1/health");
  if (health.ok !== true) throw new Error("Connector health did not return ok=true");
  const version = String(health.connectorVersion || "0");
  const [major, minor] = version.split(".").map(Number);
  if (!(major > 1 || (major === 1 && minor >= 4))) throw new Error(`Connector ${version} is older than required 1.4`);
  if (!String(health.activeTheme || "").startsWith("sitefoundry-")) throw new Error("No approved SiteFoundry theme is active");
  if (expectedProject && health.projectId !== expectedProject) throw new Error("Project ownership marker does not match WP_EXPECTED_PROJECT_ID");
  return `connector ${version}; active theme ${health.activeTheme}; project marker ${health.projectId || "(not set)"}`;
});

await check("WordPress builder capability", async () => {
  builder = await get("/wp-json/sitefoundry/v1/builder");
  if (builder.ok !== true) throw new Error("Builder endpoint did not return ok=true");
  if (expectedBuilder === "elementor_pro" && (!builder.elementorCoreActive || !builder.elementorProActive)) {
    throw new Error("Elementor Pro path selected but Elementor Core and Pro are not both active");
  }
  return expectedBuilder === "elementor_pro"
    ? `Elementor Core ${builder.elementorVersion || "active"}; Pro ${builder.elementorProVersion || "active"}`
    : "Gutenberg is the expected default; Elementor remains optional";
});

await check("Authenticated WordPress pages and seeded content", async () => {
  pages = await get("/wp-json/wp/v2/pages?context=edit&per_page=100");
  if (!Array.isArray(pages)) throw new Error("Pages endpoint did not return an array");
  const home = pages.find(page => page.slug === "home");
  const contact = pages.find(page => page.slug === "contact");
  if (!home || !contact) throw new Error("Expected seeded Home and Contact pages were not both found");
  if (expectedBuilder === "gutenberg") {
    const content = home.content?.raw || "";
    for (const block of ["<!-- wp:group", "<!-- wp:heading"]) {
      if (!content.includes(block)) throw new Error(`Home page is missing native Gutenberg block: ${block}`);
    }
  }
  return `found Home (ID ${home.id}) and Contact (ID ${contact.id})`;
});

if (expectedBuilder === "gutenberg") {
  await check("Block theme front-page template", async () => {
    const templates = await get("/wp-json/wp/v2/templates?context=edit&per_page=100");
    const front = templates.find(item => item.slug === "front-page");
    if (!front) throw new Error("front-page template not registered");
    if (!String(front.content?.raw || "").includes("<!-- wp:template-part")) {
      throw new Error("front-page template does not use reusable template parts");
    }
    return "front-page template and reusable template parts found";
  });
}

if (formPath) {
  await check("Growth Core enquiry form renders", async () => {
    const path = formPath.startsWith("/") ? formPath : "/" + formPath;
    const response = await fetch(new URL(path, root), {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} loading ${path}`);
    const html = await response.text();
    if (!html.includes('form[data-bgc-form]')) throw new Error("Growth Core form markup not found on the supplied page");
    if (!html.includes('name="bgc_token"')) throw new Error("Growth Core anti-replay token field not found");
    return `form markup and token field present at ${path}; no enquiry submitted`;
  });
}

const report = {
  checkedAt: new Date().toISOString(),
  site: root,
  mode: "read-only",
  expectedBuilder,
  result: failures ? "FAIL" : "PASS",
  passed: results.filter(item => item.status === "PASS").length,
  failed: failures,
  checks: results,
};
console.log("\nAcceptance report:");
console.log(JSON.stringify(report, null, 2));
if (process.env.WP_TEST_REPORT) {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(process.env.WP_TEST_REPORT, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  console.log(`Report saved to ${process.env.WP_TEST_REPORT}`);
}
process.exitCode = failures ? 1 : 0;
