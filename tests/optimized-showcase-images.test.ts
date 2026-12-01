import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

const publicRoot = new URL("../public/images/case-studies/", import.meta.url);
const showcases: Array<[string, number]> = [
  ["beauty-studio", 1_916_751],
  ["consultant", 1_754_259],
  ["dental-clinic", 1_816_084],
  ["renovation-contractor", 2_051_794],
  ["tuition-centre", 1_827_706],
];

test("full showcase derivatives are valid JPEGs, smaller than source PNGs, and still wired", () => {
  const component = readFileSync(new URL("../src/components/PortfolioShowcaseVisual.tsx", import.meta.url), "utf8");
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const redirects = new Map<string, { destination: string; permanent: boolean }>(
    config.redirects.map((redirect: any) => [redirect.source, redirect] as const),
  );
  for (const [slug, sourceBytes] of showcases) {
    const derivative = new URL(`optimized/${slug}-desktop.jpg`, publicRoot);
    const bytes = readFileSync(derivative);
    assert.deepEqual(bytes.subarray(0, 3), Buffer.from([0xff, 0xd8, 0xff]), `${slug} must start with a JPEG SOI marker`);
    assert.deepEqual(bytes.subarray(-2), Buffer.from([0xff, 0xd9]), `${slug} must end with a JPEG EOI marker`);
    assert.ok(statSync(derivative).size < sourceBytes * 0.3, `${slug} derivative should save at least 70%`);
    assert.match(component, new RegExp(`/images/case-studies/optimized/${slug}-desktop\\.jpg`));
    const legacyRedirect = redirects.get(`/images/case-studies/${slug}-desktop.png`);
    assert.equal(legacyRedirect?.destination, `/images/case-studies/optimized/${slug}-desktop.jpg`);
    assert.equal(legacyRedirect?.permanent, true);
  }
});

test("legacy case-study PNG URLs permanently redirect to retained JPEG derivatives", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const redirects = new Map<string, { destination: string; permanent: boolean }>(
    config.redirects.map((redirect: any) => [redirect.source, redirect] as const),
  );
  const legacyAssets = [
    "beauty-studio-desktop",
    "beauty-studio-mobile",
    "catering-desktop",
    "catering-mobile",
    "consultant-desktop",
    "consultant-mobile",
    "dental-clinic-desktop",
    "dental-clinic-mobile",
    "electrical-service-desktop",
    "electrical-service-mobile",
    "it-support-desktop",
    "it-support-mobile",
    "renovation-contractor-desktop",
    "renovation-contractor-mobile",
    "tuition-centre-desktop",
    "tuition-centre-mobile",
  ];

  for (const name of legacyAssets) {
    const source = `/images/case-studies/${name}.png`;
    const redirect = redirects.get(source);
    assert.equal(redirect?.permanent, true, `${source} must preserve its URL with a permanent redirect`);
    assert.ok(redirect?.destination.endsWith(".jpg"), `${source} must target JPEG`);
    const derivative = new URL(`../public${redirect.destination}`, import.meta.url);
    const bytes = readFileSync(derivative);
    assert.deepEqual(bytes.subarray(0, 3), Buffer.from([0xff, 0xd8, 0xff]), `${redirect.destination} must be JPEG`);
    assert.deepEqual(bytes.subarray(-2), Buffer.from([0xff, 0xd9]), `${redirect.destination} must be complete`);
    assert.ok(!existsSync(new URL(`../public${source}`, import.meta.url)), `${source} should not ship after redirect`);
  }
});

test("legacy studio PNG URLs permanently redirect to dimension-preserving JPEGs", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const redirects = new Map<string, { destination: string; permanent: boolean }>(
    config.redirects.map((redirect: any) => [redirect.source, redirect] as const),
  );
  for (const name of ["studio-hero-v2", "studio-process-v2", "studio-work-v2", "studio-insights-v2"]) {
    const sourcePath = `/images/${name}.png`;
    const redirect = redirects.get(sourcePath);
    assert.equal(redirect?.destination, `/images/optimized/${name}.jpg`);
    assert.equal(redirect?.permanent, true);
    const original = new URL(`../public${sourcePath}`, import.meta.url);
    const derivative = new URL(`../public${redirect.destination}`, import.meta.url);
    assert.equal(existsSync(original), false);
    const bytes = readFileSync(derivative);
    assert.deepEqual(bytes.subarray(0, 3), Buffer.from([0xff, 0xd8, 0xff]));
    assert.deepEqual(bytes.subarray(-2), Buffer.from([0xff, 0xd9]));
    assert.ok(statSync(derivative).size < 500_000);
  }
});
