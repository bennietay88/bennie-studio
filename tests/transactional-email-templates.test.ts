
import test from "node:test";
import assert from "node:assert/strict";
import { transactionalDefinitions, transactionalKeys, validateTransactionalTemplate, renderTransactionalTemplate, demoTransactionalContext } from "../src/lib/transactionalEmailTemplates.ts";
import { loadTransactionalTemplate, registerTransactionalTemplateRoutes } from "../server/transactionalEmailTemplates.ts";
test("all defaults are valid and render protected action and notices in both formats",()=>{
  for(const key of transactionalKeys){
    assert.ok(validateTransactionalTemplate(key,transactionalDefinitions[key].defaults));
    const r=renderTransactionalTemplate(key,null,demoTransactionalContext,"https://app.bennietay.com/test?x=1&y=2");
    assert.match(r.html,/href="https:\/\/app\.bennietay\.com\/test\?x=1&amp;y=2"/);
    assert.match(r.text,/https:\/\/app\.bennietay\.com\/test/);
    assert.doesNotMatch(r.text,/\{\{/);
  }
});
test("rejects header injection, unknown placeholders, HTML and arbitrary links",()=>{
  const t=transactionalDefinitions.onboarding.defaults;
  for(const bad of [{subject:"hello\nBcc: test"},{body:"{{secret}}"},{body:"<script>x</script>"},{body:"https://evil.test"},{cta:"{{business_name}}"}])assert.equal(validateTransactionalTemplate("onboarding",{...t,...bad}),false);
});
test("escapes recipient context and retains safe defaults if persisted copy is invalid",()=>{
  const r=renderTransactionalTemplate("onboarding",{body:"bad"},{...demoTransactionalContext,business_name:"<img src=x>"}, "https://app.bennietay.com/");
  assert.match(r.html,/&lt;img src=x&gt;/);assert.doesNotMatch(r.html,/<img/);
  assert.throws(()=>renderTransactionalTemplate("onboarding",null,demoTransactionalContext,"javascript:alert(1)"));
});
test("dispatch reads published copy only, never drafts; database failure falls back",async()=>{
  const published={...transactionalDefinitions.onboarding.defaults,subject:"Published"};
  const db={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{content:{revision:"r",published,draft:{...published,subject:"Draft"}}},error:null})})})})};
  assert.equal((await loadTransactionalTemplate(db,"onboarding")).subject,"Published");
  assert.equal((await loadTransactionalTemplate({from:()=>{throw Error("offline")}},"onboarding")).subject,transactionalDefinitions.onboarding.defaults.subject);
});
test("non-super-admin cannot read or write templates or send tests",async()=>{
  const handlers:Function[]=[];
  const app={get:(_p:string,...h:Function[])=>handlers.push(h.at(-1)!),patch:(_p:string,...h:Function[])=>handlers.push(h.at(-1)!),post:(_p:string,...h:Function[])=>handlers.push(h.at(-1)!)};
  registerTransactionalTemplateRoutes({app,authenticate:()=>{},rateLimit:()=>()=>{},getProfileForUser:async()=>({role:"business_admin",status:"active"}),supabaseAdmin:{from:()=>{throw Error("unexpected DB access")}},sendConfiguredEmail:()=>{throw Error("unexpected email")}});
  for(const handler of handlers){let code=0;const res={status:(c:number)=>{code=c;return res},json:()=>{}};await handler({user:{id:"u"}},res);assert.equal(code,403);}
});
