import { chromium, devices } from "@playwright/test";
import { fixtureOrigin } from "./p1-benchmark-guard.mjs";
const origin = await fixtureOrigin();
const browser = await chromium.launch({headless:true});
const results=[];
try {
  for(const device of ["Desktop Chrome","Pixel 7"]){
    const context=await browser.newContext({...devices[device]});
    try {
      // Collect document-level metrics; reload is a warm navigation, not SPA routing.
      await context.addInitScript(()=>{
        const result={fcp:null,lcp:null,cls:0};
        window.__p1Metrics=result;
        const observe=(type,fn)=>{try{new PerformanceObserver(list=>list.getEntries().forEach(fn)).observe({type,buffered:true});}catch{}};
        observe("paint",entry=>{if(entry.name==="first-contentful-paint")result.fcp=entry.startTime;});
        observe("largest-contentful-paint",entry=>{result.lcp=entry.startTime;});
        let sessionStart=0,sessionLast=0,sessionValue=0;
        observe("layout-shift",entry=>{if(entry.hadRecentInput)return;if(!sessionStart||entry.startTime-sessionLast>1000||entry.startTime-sessionStart>5000){sessionStart=entry.startTime;sessionValue=0;}sessionLast=entry.startTime;sessionValue+=entry.value;result.cls=Math.max(result.cls,sessionValue);});
      });
      const page=await context.newPage();
      for(const route of ["/","/pricing"]){
        for(const mode of ["first-navigation","warm-reload"]){
          if(mode==="first-navigation"){await page.goto(origin+route,{waitUntil:"load",timeout:30000});}
          else await page.reload({waitUntil:"load",timeout:30000});
          await page.waitForTimeout(2000);
          const metrics=await page.evaluate(()=>({ ...window.__p1Metrics, navigationMs:performance.getEntriesByType("navigation")[0]?.duration ?? null }));
          results.push({device,route,mode,...metrics});
        }
      }
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
console.log(JSON.stringify({environment:"local synthetic fixture",note:"No INP or production field measurement; first navigation on pricing may reuse shared assets.",results},null,2));
