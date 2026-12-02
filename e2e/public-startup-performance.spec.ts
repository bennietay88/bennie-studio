import { test, expect } from "@playwright/test";

test("homepage renders actual React content while public CMS requests are pending", async ({ page }) => {
  await page.addInitScript(() => {
    const metrics = { fcp: null as number | null, lcp: null as number | null };
    (window as any).__startupMetrics = metrics;
    try { new PerformanceObserver(list => { for (const entry of list.getEntries()) if (entry.name === "first-contentful-paint") metrics.fcp=entry.startTime; }).observe({type:"paint",buffered:true}); } catch {}
    try { new PerformanceObserver(list => { for (const entry of list.getEntries()) metrics.lcp=entry.startTime; }).observe({type:"largest-contentful-paint",buffered:true}); } catch {}
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/public/platform-site-cms", async route => {
    await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({content:null}) });
  });
  await page.route("**/api/public/studio-showcases", async route => {
    await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({showcases:{},portfolio:null}) });
  });
  try {
    await page.goto("/", {waitUntil:"domcontentloaded"});
    await expect(page.locator("#root").getByRole("heading", {level:1}).first()).toBeVisible({timeout: 2000});
    await expect(page.locator("#bt-public-start")).toHaveCount(0);
    await expect(page.locator("#root").getByText("Loading…", {exact:true})).toHaveCount(0);
  } finally { release(); }
  await page.waitForLoadState("load");
  const metrics = await page.evaluate(() => ({ ...(window as any).__startupMetrics, navigationMs: (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming)?.duration ?? null }));
  console.log("P1_STARTUP_METRICS " + JSON.stringify({ project: test.info().project.name, ...metrics }));
  await test.info().attach("startup-metrics", { body: JSON.stringify(metrics), contentType: "application/json" });
});

test("static homepage shell never appears on login", async ({ page }) => {
  await page.goto("/login", {waitUntil:"domcontentloaded"});
  await expect(page.locator("#bt-public-start")).toBeHidden();
});

test("local fixture handles bounded concurrent public reads", async ({ request }) => {
 const health=await request.get("/api/health-check");
 expect(health.ok()).toBeTruthy();
 expect((await health.json()).dependencies.supabase).toBe("test-fixture");
 const results: number[]=[];
 for(let batch=0;batch<3;batch++){
  const responses=await Promise.all(Array.from({length:6},async(_,i)=>{
   const start=performance.now();
   const response=await request.get(["/","/pricing","/api/public/site-config"][i%3]);
   await response.body();results.push(performance.now()-start);return response.status();
  }));
  expect(responses).toEqual(Array(6).fill(200));
 }
 const sorted=[...results].sort((a,b)=>a-b);
 const summary={requests:18,concurrency:6,p50Ms:sorted[Math.ceil(sorted.length*.5)-1],p95Ms:sorted[Math.ceil(sorted.length*.95)-1]};
 console.log("P1_FIXTURE_LOAD " + JSON.stringify({project:test.info().project.name,...summary}));
 await test.info().attach("fixture-load-metrics",{body:JSON.stringify(summary),contentType:"application/json"});
});

test("warm public navigation records transition to a visible route heading",async({page})=>{
 await page.goto("/",{waitUntil:"domcontentloaded"});
 await expect(page.locator("#root").getByRole("heading",{level:1}).first()).toBeVisible();
 const pricing=page.getByRole("link",{name:"Pricing",exact:true}).first();
 await pricing.scrollIntoViewIfNeeded();
 const previousHeading=await page.locator("#root").getByRole("heading",{level:1}).first().innerText();
 const started=Date.now();
 await pricing.click();
 await expect(page).toHaveURL(/\/pricing\/?$/);
 const nextHeading=page.locator("#root").getByRole("heading",{level:1}).first();
 await expect(nextHeading).toBeVisible();
 await expect(nextHeading).not.toHaveText(previousHeading);
 const elapsed=Date.now()-started;
 console.log("P1_WARM_NAVIGATION "+JSON.stringify({project:test.info().project.name,durationMs:elapsed}));
 await test.info().attach("warm-navigation",{body:JSON.stringify({durationMs:elapsed}),contentType:"application/json"});
});

test("slow homepage module retains editorial first paint until actual homepage commits",async({page})=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route(/\/assets\/BrandLedLandingPage-[^/]+\.js(?:\?.*)?$/,async route=>{await gate;await route.continue();});
  try{
    await page.goto("/",{waitUntil:"domcontentloaded"});
    const shell=page.locator("#bt-public-start[data-bt-home]");
    await expect(shell).toBeVisible();
    await expect(shell.getByText("Make the next quote feel easy.",{exact:true})).toBeVisible();
    await expect(page.locator(".bt-public-route-skeleton")).toHaveCount(0);
    await expect(page.getByText("Loading…",{exact:true})).toHaveCount(0);
  }finally{release();}
  await expect(page.locator("#root #c26-title")).toBeVisible();
  await expect(page.locator("#bt-public-start")).toHaveCount(0);
  await expect(page.locator("#root .sfn-signature")).toBeVisible();
});
