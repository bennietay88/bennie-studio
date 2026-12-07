import assert from "node:assert/strict";
import {test} from "node:test";
import {activeNavigationPath,clampSidebarWidth,parseNavigationPreferences,visibleShortcuts,moveFavorite,rememberRecent,navigationStorageKey} from "../src/lib/workspaceNavigation";
test("preference storage clamps invalid widths and tolerates invalid JSON",()=>{
  assert.equal(parseNavigationPreferences("{").width,288);
  assert.equal(clampSidebarWidth(100),220);assert.equal(clampSidebarWidth(999),380);
  const p=parseNavigationPreferences(JSON.stringify({width:260,collapsed:true,expanded:{Sales:false,invalid:5},favorites:["/admin/prospects","/admin/prospects","https://example.com"],recent:["/dashboard"]}));
  assert.deepEqual(p.favorites,["/admin/prospects"]);assert.deepEqual(p.expanded,{Sales:false});assert.equal(p.collapsed,true);
});
test("shortcut rendering cannot restore revoked or hidden navigation",()=>{
  const allowed=[{to:"/dashboard",label:"Overview"},{to:"/dashboard/leads",label:"Leads"}];
  assert.deepEqual(visibleShortcuts(["/admin","/dashboard/leads","/dashboard/leads","/dashboard/billing"],allowed),[allowed[1]]);
  assert.notEqual(navigationStorageKey("user","staff","a"),navigationStorageKey("user","staff","b"));
  assert.notEqual(navigationStorageKey("user","staff","a"),navigationStorageKey("user","business_admin","a"));
});
test("longest route wins and root does not match every nested route",()=>{
  assert.equal(activeNavigationPath("/dashboard/funnels/plans",["/dashboard","/dashboard/funnels","/dashboard/funnels/plans"]),"/dashboard/funnels/plans");
  assert.equal(activeNavigationPath("/admin/unknown",["/admin"]),undefined);
  assert.equal(activeNavigationPath("/dashboard/leads/abc",["/dashboard","/dashboard/leads"]),"/dashboard/leads");
});
test("favorites reorder without changing membership and recent history is bounded",()=>{
  assert.deepEqual(moveFavorite(["a","b","c"],"c","a"),["c","a","b"]);
  assert.deepEqual(moveFavorite(["a","b","c"],"a","c"),["b","c","a"]);
  assert.deepEqual(moveFavorite(["a","b"],"unknown","a"),["a","b"]);
  assert.deepEqual(rememberRecent(["b","a","c","d","e"],"a"),["a","b","c","d","e"]);
  assert.equal(rememberRecent(["a","b","c","d","e"],"f").length,5);
});
