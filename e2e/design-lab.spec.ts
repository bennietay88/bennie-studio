import { test, expect } from "@playwright/test";
// Independent visual studies can be distributed across shards; deterministic
// layout regressions must fail immediately rather than repeat every case.
test.describe.configure({mode:"parallel",retries:0});
const industries=["renovation","dental","accounting","restaurant","software","wellness","photography","retail","education","it"];
const layouts:Record<string,string[]>={renovation:["conversion","cinematic","bold"],dental:["clinical","editorial","minimal"],accounting:["editorial","minimal","enterprise"],restaurant:["hospitality","organic","cinematic"],software:["product","enterprise","minimal"],wellness:["organic","cinematic","clinical"],photography:["portfolio","bold","cinematic"],retail:["collection","cinematic","organic"],education:["organic","bold","editorial"],it:["enterprise","product","conversion"]};
test("design lab compares actual renderer outputs",async({page})=>{
 await page.goto("/design-lab");
 await expect(page.getByRole("heading",{name:"One business brief. Three design directions."})).toBeVisible();
 await page.getByRole("combobox",{name:"Business type"}).selectOption("dental");
 await page.getByRole("button",{name:/Concept 2/}).click();
 await expect(page.locator("iframe")).toHaveAttribute("src","/design-lab/preview/dental/1");
 await expect(page.frameLocator("iframe").locator(".bt-website-renderer")).toBeVisible();
 await page.getByRole("button",{name:"Mobile",exact:true}).click();
 await expect(page.locator("iframe")).toHaveCSS("max-width","390px");
 await expect(page.frameLocator("iframe").getByRole("button",{name:"Open Menu"})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"Cookie preferences",exact:false})).toHaveCount(0);
 await expect(page.getByRole("link",{name:"Use this direction"})).toHaveAttribute("href",/designPack=editorial_authority/);
});
for(const industry of industries)for(const index of [0,1,2]){
 test("visual baseline "+industry+" "+index,async({page},info)=>{
  test.skip(process.env.DESIGN_MATRIX!=="1" && !(industry==="renovation"&&index===0),"Full 30-concept matrix is opt-in");
  await page.goto("/design-lab/preview/"+industry+"/"+index);
  const renderer=page.locator(".bt-website-renderer");
  await expect(renderer).toBeVisible();
  await expect(page.getByText("Illustrative design study · Not a real customer website · Forms are simulated",{exact:true})).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  await expect(renderer).not.toContainText(/Evidence before claims|Customer proof slots stay empty|The website structure is designed to answer/);
  await expect(renderer).toHaveAttribute("data-design-pack-version","1.1.0",{timeout:3000});
  const hero=renderer.locator("[data-pack-hero]");
  await expect(hero).toHaveAttribute("data-pack-hero",layouts[industry][index],{timeout:3000});
  await expect(page.getByRole("dialog",{name:"Cookie preferences",exact:false})).toHaveCount(0);
  const heading=hero.locator("h1");
  await expect(heading).toBeVisible();
  await expect(heading).not.toContainText(/for customers$|for clients$|Business Website Ready/i);
  const dimensions=await heading.evaluate(el=>{const r=el.getBoundingClientRect();const style=getComputedStyle(el);return {font:parseFloat(style.fontSize),left:r.left,right:r.right,scroll:el.scrollWidth,client:el.clientWidth,viewport:document.documentElement.clientWidth};});
  expect(dimensions.font).toBeLessThanOrEqual(dimensions.viewport<760?43:70);
  expect(dimensions.left).toBeGreaterThanOrEqual(-1);
  expect(dimensions.right).toBeLessThanOrEqual(dimensions.viewport+1);
  expect(dimensions.scroll-dimensions.client).toBeLessThanOrEqual(2);
  const photo=hero.locator("img");
  await expect(photo).toBeVisible();
  await expect.poll(()=>photo.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const brand=renderer.locator("nav .bt-pack-brand-name").first();
  await expect(brand).toBeVisible();
  expect(await brand.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
  const ctas=renderer.locator("[data-pack-cta], [data-pack-nav-cta]");
  for(const button of await ctas.all()){
    if(!await button.isVisible())continue;
    const ratio=await button.evaluate(el=>{
      const style=getComputedStyle(el);
      const luminance=(value:string)=>{const values=value.match(/[\d.]+/g)?.slice(0,3).map(Number)||[0,0,0];return values.reduce((sum,n,i)=>{const c=n/255;return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)},0)};
      const a=luminance(style.color), b=luminance(style.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  }
  const broken=await renderer.locator("img").evaluateAll(images=>images.filter(node=>{const img=node as HTMLImageElement;return img.complete&&img.naturalWidth===0&&Boolean(img.currentSrc);}).map(node=>(node as HTMLImageElement).currentSrc));
  expect(broken).toEqual([]);
  expect(overflow).toBeLessThanOrEqual(2);
  await info.attach(industry+"-"+index+"-"+info.project.name,{body:await page.screenshot({fullPage:true,animations:"disabled"}),contentType:"image/png"});
 });
}
