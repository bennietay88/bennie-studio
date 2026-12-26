import assert from "node:assert/strict";
import test from "node:test";
import { projectOfferList } from "../src/lib/customProjectOffers";
import { packageList } from "../src/lib/customWebsitePackages";

test("custom project starting budgets are displayed in the same MYR currency as quote records", () => {
  assert.deepEqual(projectOfferList.map(item => [item.id,item.price,item.displayPrice]), [
    ["brand",3800,"RM 3,800"],
    ["growth",5800,"RM 5,800"],
    ["online-store",7800,"RM 7,800"],
  ]);
});

test("starter WordPress packages display their MYR price book without changing quote amounts", () => {
  assert.deepEqual(packageList.map(item => [item.id,item.price,item.displayPrice]), [
    ["landing",800,"RM 800"],
    ["corporate",1500,"RM 1,500"],
    ["ecommerce",3000,"RM 3,000"],
  ]);
});
