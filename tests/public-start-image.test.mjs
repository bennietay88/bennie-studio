import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const startup = readFileSync(new URL("../public/public-start.js", import.meta.url), "utf8");

function runStartup({ hostname = "app.bennietay.com", pathname = "/", maintenance = false } = {}) {
  const attributes = new Map();
  const image = {
    fetchPriority: "auto",
    src: "",
    getAttribute(name) {
      return name === "data-bt-home-src" ? "/template-assets/flagship-renovation.jpg" : null;
    },
  };
  const shell = {
    hidden: true,
    getAttribute(name) { return name === "data-bt-path" ? null : null; },
    querySelector(selector) { return selector === "img[data-bt-home-src]" ? image : null; },
  };
  const appended = [];
  const document = {
    currentScript: { getAttribute: (name) => name === "data-bt-home-module" ? "/assets/BrandLedLandingPage-test.js" : null },
    documentElement: { setAttribute: (name, value) => attributes.set(name, value) },
    head: { appendChild: (node) => appended.push(node) },
    getElementById: (id) => id === "bt-public-start" ? shell : null,
    createElement: (tag) => ({ tag }),
  };
  vm.runInNewContext(startup, {
    document,
    location: { hostname, pathname },
    sessionStorage: { getItem: () => JSON.stringify({ maintenanceMode: maintenance }) },
  });
  return { attributes, appended, image, shell };
}

test("homepage study image has no parser-discovered source", () => {
  const imageTag = html.match(/<img[^>]*data-bt-home-src="[^"]+"[^>]*>/)?.[0];
  assert.ok(imageTag, "homepage study image exists");
  assert.doesNotMatch(imageTag, /\ssrc=/i);
  assert.match(imageTag, /width="640"/);
  assert.match(imageTag, /height="480"/);
});

test("platform homepage requests and prioritizes the study image", () => {
  const { attributes, appended, image, shell } = runStartup();
  assert.equal(shell.hidden, false);
  assert.equal(image.src, "/template-assets/flagship-renovation.jpg");
  assert.equal(image.fetchPriority, "high");
  assert.equal(attributes.has("data-bt-public-start"), true);
  assert.equal(appended.length, 1);
});

test("dashboard does not request the homepage image or preload its module", () => {
  const { attributes, appended, image, shell } = runStartup({ pathname: "/dashboard" });
  assert.equal(shell.hidden, true);
  assert.equal(image.src, "");
  assert.equal(attributes.has("data-bt-public-start"), false);
  assert.equal(appended.length, 0);
});

test("customer domains and maintenance mode do not request the homepage image", () => {
  const customDomain = runStartup({ hostname: "client.example", pathname: "/" });
  const maintenance = runStartup({ maintenance: true });
  assert.equal(customDomain.image.src, "");
  assert.equal(customDomain.appended.length, 0);
  assert.equal(maintenance.image.src, "");
  assert.equal(maintenance.appended.length, 0);
});
