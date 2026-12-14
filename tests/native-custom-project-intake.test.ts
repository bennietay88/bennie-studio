import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {customProjectQuoteInterest} from "../src/lib/customWebsitePackages";
import {COMMERCIAL_PILOTS, SALES_PRODUCT_SLUGS} from "../src/lib/commercialExecution";

const reference = (customPackage: string, customPaymentPlan: string) => customProjectQuoteInterest({selectedProduct:"custom-wordpress",market:"MY",customPackage,customPaymentPlan});
test("native project references match the existing MYR catalogue in minor units", () => {
  for(const [id,base,full] of [["landing",80000,80000],["corporate",150000,142500],["ecommerce",300000,285000]] as const) {
    const deposit = reference(id,"deposit");
    assert.deepEqual(deposit,{packageId:id,paymentPlan:"deposit",currency:"MYR",nonBinding:true,baseAmount:base,initialPaymentAmount:base/2,discountAmount:0,totalPayable:base,balanceDue:base/2});
    assert.deepEqual(reference(id,"full"),{packageId:id,paymentPlan:"full",currency:"MYR",nonBinding:true,baseAmount:base,initialPaymentAmount:full,discountAmount:base-full,totalPayable:full,balanceDue:0});
  }
});
test("reference calculation rejects unsupported currencies, products, packages and plans", () => {
  const input = {selectedProduct:"custom-wordpress",market:"MY",customPackage:"corporate",customPaymentPlan:"deposit"};
  for (const bad of [{market:"INTL"},{market:"SG"},{selectedProduct:"managed-website"},{customPackage:"unknown"},{customPaymentPlan:""},{customPaymentPlan:"installment"}]) assert.equal(customProjectQuoteInterest({...input,...bad}),null);
  assert.equal(customProjectQuoteInterest(input)?.nonBinding,true);
});
test("consultation intake computes references server-side and does not silently lose attribution", () => {
  const source=(path:string)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const intake=source("server/platformLeadRoutes.ts");
  assert.ok(intake.includes('customPaymentPlan: z.enum(["full","deposit"])'));
  assert.ok(intake.includes('customProjectQuoteInterest({ selectedProduct, market, customPackage, customPaymentPlan })'));
  assert.ok(intake.includes('selectedProduct === "custom-wordpress" && market === "MY" ? "MYR" : currency'));
  assert.ok(intake.includes('selectedProduct === "custom-wordpress" ? null : previewId'));
  assert.ok(intake.includes('leadType === "newsletter_opt_in" || selectedProduct === "custom-wordpress" ? payloads.slice(0, 1)'));
  assert.ok(source("src/components/BookDemo.tsx").includes("Final written quote required. No payment is collected here."));
  const booking=source("server/publicCallBookingRoutes.ts");
  assert.ok(booking.includes("z.enum(consultationProducts)"));
  assert.ok(booking.includes("[...SALES_PRODUCT_SLUGS, ...COMMERCIAL_PILOTS.map(p => p.id)]"));
  assert.ok([...SALES_PRODUCT_SLUGS,...COMMERCIAL_PILOTS.map(p=>p.id)].includes("custom-wordpress"));
});
