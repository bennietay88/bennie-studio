import assert from "node:assert/strict";
import test from "node:test";
import {
  customServiceGroups,
  customServiceQuotePath,
  formatCustomServicePrice,
  getCustomServiceInterest,
  mainProjectServices,
  quickJobServices,
  recurringServices,
} from "../src/lib/customServiceCatalogue";

test("custom service catalogue exposes the three intended buying paths", () => {
  assert.deepEqual(customServiceGroups.map((group) => group.id), ["quick-jobs", "main-projects", "recurring-support"]);
  assert.equal(quickJobServices.length, 13);
  assert.equal(mainProjectServices.length, 5);
  assert.equal(recurringServices.length, 3);
});

test("MYR and USD are separately authored price books, not a calculated FX conversion", () => {
  const business = getCustomServiceInterest("business-website");
  const maintenance = getCustomServiceInterest("website-maintenance");
  assert.ok(business && maintenance);
  assert.equal(formatCustomServicePrice(business, "MY"), "RM 3,800–RM 6,300");
  assert.equal(formatCustomServicePrice(business, "INTL"), "From $1,200");
  assert.equal(formatCustomServicePrice(maintenance, "MY"), "RM 350–RM 650");
  assert.equal(formatCustomServicePrice(maintenance, "INTL"), "From $49");
  assert.equal(formatCustomServicePrice(getCustomServiceInterest("online-store")!, "INTL"), "From $2,500");
});

test("service interests are allowlisted and route through the existing custom enquiry flow", () => {
  assert.equal(getCustomServiceInterest("unknown-service"), null);
  assert.equal(customServiceQuotePath("business-website", "MY"), "/book-demo?product=custom-wordpress&market=MY&source=custom-websites&service=business-website&package=brand");
  assert.equal(customServiceQuotePath("landing-page", "INTL"), "/book-demo?product=custom-wordpress&market=INTL&source=custom-websites&service=landing-page");
  assert.equal(customServiceQuotePath("custom-business-app", "INTL"), "/book-demo?product=custom-wordpress&market=INTL&source=custom-websites&service=custom-business-app");
  assert.equal(customServiceQuotePath("not-a-service", "MY"), null);
});

test("existing MYR custom-project and starter-package identifiers remain mapped", () => {
  assert.equal(getCustomServiceInterest("landing-page")?.quotePackage, undefined);
  assert.equal(getCustomServiceInterest("business-website")?.quotePackage, "brand");
  assert.equal(getCustomServiceInterest("premium-wordpress")?.quotePackage, "growth");
  assert.equal(getCustomServiceInterest("online-store")?.quotePackage, "online-store");
});