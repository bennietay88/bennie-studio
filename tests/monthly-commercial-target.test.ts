import test from "node:test";
import assert from "node:assert/strict";
import { getGoalState, malaysiaMonth, targetForMonth } from "../src/lib/monthlyCommercialTarget.ts";
const period={from:"2026-12-01",to:"2026-12-15"};
const summary={base_currency:"USD",operating_profit_estimate:800,transaction_count:2,unresolved_fx_count:0,unreconciled_count:0,review_needed_count:0};
test("targets are limited to explicitly configured months",()=>{assert.equal(targetForMonth("2026-12"),2000);assert.equal(targetForMonth("2027-01"),5000);assert.equal(targetForMonth("2027-02"),null);assert.equal(malaysiaMonth(new Date("2026-12-31T16:30:00Z")),"2027-01");});
test("never infer net income from missing, empty, unconverted, unreconciled or mismatched records",()=>{for(const s of [null,{...summary,transaction_count:0},{...summary,base_currency:"MYR"},{...summary,unreconciled_count:1},{...summary,unresolved_fx_count:1},{...summary,review_needed_count:1}])assert.equal(getGoalState(s,period,"2026-12").profitUsd,null);assert.equal(getGoalState(summary,period,"2027-01").profitUsd,null);});
test("reconciled USD month estimate yields an estimated gap",()=>{assert.equal(getGoalState(summary,period,"2026-12").gap,1200);});
